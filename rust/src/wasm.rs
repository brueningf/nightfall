//! Minimal zero-dependency `#[no_mangle] pub extern "C"` WASM ABI for NightFall.
//!
//! All simulation state lives inside a single static cell (safe on single-threaded
//! `wasm32-unknown-unknown`) and exposes flat scalar getters/commands plus a static
//! RGBA framebuffer shared with JS without `serde` or `wasm-bindgen`.

use std::cell::UnsafeCell;

use crate::constants::{create_initial_state, create_initial_techs};
use crate::engine::{
    banish_demons, calculate_defense, calculate_growth, calculate_population_breakdown,
    calculate_production, effective_banish_cost, ignite_core, normalize_allocation, process_turn,
    set_allocation, set_stance, start_research,
};
use crate::invariants::validate_invariants;
use crate::pixel_art::{self, SceneInput, FRAME_BYTES, HEIGHT, WIDTH};
use crate::types::{
    DefenseStance, Difficulty, FinalStandState, GameState, HeroStatus, TechId, NUM_TECHS, SCALE,
};

struct SyncCell<T>(UnsafeCell<T>);
unsafe impl<T> Sync for SyncCell<T> {}

impl<T> SyncCell<T> {
    const fn new(val: T) -> Self {
        Self(UnsafeCell::new(val))
    }

    #[allow(clippy::mut_from_ref)]
    unsafe fn get_mut(&self) -> &mut T {
        &mut *self.0.get()
    }
}

static FRAMEBUFFER: SyncCell<[u8; FRAME_BYTES]> = SyncCell::new([0u8; FRAME_BYTES]);
static ENGINE_STATE: SyncCell<Option<GameState>> = SyncCell::new(None);

fn with_state_mut<R>(f: impl FnOnce(&mut GameState) -> R) -> R {
    unsafe {
        let slot = ENGINE_STATE.get_mut();
        if slot.is_none() {
            *slot = Some(create_initial_state(Difficulty::Veteran));
        }
        f(slot.as_mut().unwrap())
    }
}

fn with_state<R>(f: impl FnOnce(&GameState) -> R) -> R {
    with_state_mut(|s| f(s))
}

// ---------------------------------------------------------------------------
// Framebuffer & Pixel Art Renderer ABI
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn nf_frame_ptr() -> *const u8 {
    unsafe { FRAMEBUFFER.get_mut().as_ptr() }
}

#[no_mangle]
pub extern "C" fn nf_frame_len() -> usize {
    FRAME_BYTES
}

#[no_mangle]
pub extern "C" fn nf_frame_width() -> u32 {
    WIDTH as u32
}

#[no_mangle]
pub extern "C" fn nf_frame_height() -> u32 {
    HEIGHT as u32
}

#[no_mangle]
pub extern "C" fn nf_render_menu(frame: u32) {
    unsafe {
        let buf = FRAMEBUFFER.get_mut();
        pixel_art::render_menu(frame, buf);
    }
}

#[no_mangle]
pub extern "C" fn nf_render_fortress(frame: u32) {
    let input = with_state(|s| SceneInput {
        turn: s.turn,
        wall_health: s.wall_health,
        max_wall_health: s.max_wall_health,
        farmers: s.population.farmers,
        miners: s.population.miners,
        soldiers: s.population.soldiers,
        scientists: s.population.scientists,
        hero_ready: s.hero.status == HeroStatus::Ready,
        stance: s.stance.as_u32() as u8,
        final_stand_active: s.final_stand.active,
        final_stand_turns: s.final_stand.turns_remaining,
        demon_strength_int: (s.demon_strength_milli / SCALE).max(0) as u32,
        game_over: s.game_over,
        victory: s.victory,
    });
    unsafe {
        let buf = FRAMEBUFFER.get_mut();
        pixel_art::render_fortress(&input, frame, buf);
    }
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn nf_render_fortress_params(
    turn: u32,
    wall_health: u32,
    max_wall_health: u32,
    farmers: u32,
    miners: u32,
    soldiers: u32,
    scientists: u32,
    hero_ready: u32,
    stance: u32,
    final_stand_active: u32,
    final_stand_turns: u32,
    demon_strength_int: u32,
    game_over: u32,
    victory: u32,
    frame: u32,
) {
    let input = SceneInput {
        turn,
        wall_health,
        max_wall_health,
        farmers,
        miners,
        soldiers,
        scientists,
        hero_ready: hero_ready != 0,
        stance: stance.min(2) as u8,
        final_stand_active: final_stand_active != 0,
        final_stand_turns,
        demon_strength_int,
        game_over: game_over != 0,
        victory: victory != 0,
    };
    unsafe {
        let buf = FRAMEBUFFER.get_mut();
        pixel_art::render_fortress(&input, frame, buf);
    }
}

// ---------------------------------------------------------------------------
// Simulation Commands ABI
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn nf_init(difficulty: u32) {
    let diff = Difficulty::from_u32(difficulty).unwrap_or(Difficulty::Veteran);
    unsafe {
        *ENGINE_STATE.get_mut() = Some(create_initial_state(diff));
    }
}

#[no_mangle]
pub extern "C" fn nf_set_allocation(farmers: i32, miners: i32, soldiers: i32) {
    with_state_mut(|s| set_allocation(s, farmers, miners, soldiers));
}

#[no_mangle]
pub extern "C" fn nf_set_stance(stance: u32) {
    if let Some(st) = DefenseStance::from_u32(stance) {
        with_state_mut(|s| set_stance(s, st));
    }
}

#[no_mangle]
pub extern "C" fn nf_start_research(tech_id: u32) -> u32 {
    match TechId::from_u32(tech_id) {
        Some(tid) => with_state_mut(|s| u32::from(start_research(s, tid))),
        None => 0,
    }
}

#[no_mangle]
pub extern "C" fn nf_banish() -> u32 {
    with_state_mut(|s| u32::from(banish_demons(s)))
}

#[no_mangle]
pub extern "C" fn nf_ignite() -> u32 {
    with_state_mut(|s| u32::from(ignite_core(s)))
}

#[no_mangle]
pub extern "C" fn nf_process_turn() -> u32 {
    with_state_mut(|s| u32::from(process_turn(s)))
}

/// Restores a core simulation snapshot into the WASM engine (used when loading localStorage saves).
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn nf_set_state_core(
    turn: u32,
    difficulty: u32,
    stance: u32,
    food_milli: i64,
    wood_milli: i64,
    shards_milli: i64,
    pop_total_milli: i64,
    alloc_farmers: i32,
    alloc_miners: i32,
    alloc_soldiers: i32,
    wall_health: u32,
    max_wall_health: u32,
    demon_strength_milli: i64,
    hero_level: u32,
    hero_xp: u32,
    hero_might: u32,
    hero_ready: u32,
    hero_cooldown: u32,
    active_research_id: i32,
    tech_unlocked_mask: u32,
    final_stand_active: u32,
    final_stand_turns: u32,
    game_over: u32,
    victory: u32,
) {
    let diff = Difficulty::from_u32(difficulty).unwrap_or(Difficulty::Veteran);
    let mut s = create_initial_state(diff);
    s.turn = turn.max(1);
    s.stance = DefenseStance::from_u32(stance).unwrap_or(DefenseStance::Standard);
    s.resources.food_milli = food_milli.max(0);
    s.resources.wood_milli = wood_milli.max(0);
    s.resources.shards_milli = shards_milli.max(0);
    s.allocation = normalize_allocation(alloc_farmers, alloc_miners, alloc_soldiers);
    s.population = calculate_population_breakdown(pop_total_milli.max(0), s.allocation);
    s.max_wall_health = max_wall_health.max(1);
    s.wall_health = wall_health.min(s.max_wall_health);
    s.demon_strength_milli = demon_strength_milli.max(0);
    s.hero.level = hero_level.max(1);
    s.hero.xp = hero_xp;
    s.hero.might = hero_might;
    s.hero.status = if hero_ready != 0 {
        HeroStatus::Ready
    } else {
        HeroStatus::Recovering
    };
    s.hero.cooldown = hero_cooldown;
    s.techs = create_initial_techs();
    for id in TechId::ALL {
        if (tech_unlocked_mask & (1u32 << id.index())) != 0 {
            s.techs[id.index()].unlocked = true;
        }
    }
    s.active_research_id = if active_research_id >= 0 {
        TechId::from_u32(active_research_id as u32)
    } else {
        None
    };
    s.final_stand = FinalStandState {
        active: final_stand_active != 0,
        turns_remaining: final_stand_turns,
    };
    s.game_over = game_over != 0;
    s.victory = victory != 0 && s.game_over;

    unsafe {
        *ENGINE_STATE.get_mut() = Some(s);
    }
}

#[no_mangle]
pub extern "C" fn nf_set_tech_progress_milli(tech_id: u32, progress_milli: i64) {
    if let Some(tid) = TechId::from_u32(tech_id) {
        with_state_mut(|s| {
            s.research_progress_milli[tid.index()] = progress_milli.max(0);
        });
    }
}

// ---------------------------------------------------------------------------
// Scalar State Getters ABI
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn nf_get_turn() -> u32 {
    with_state(|s| s.turn)
}

#[no_mangle]
pub extern "C" fn nf_get_stance() -> u32 {
    with_state(|s| s.stance.as_u32())
}

#[no_mangle]
pub extern "C" fn nf_get_difficulty() -> u32 {
    with_state(|s| s.difficulty.as_u32())
}

#[no_mangle]
pub extern "C" fn nf_get_food_milli() -> i64 {
    with_state(|s| s.resources.food_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_wood_milli() -> i64 {
    with_state(|s| s.resources.wood_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_shards_milli() -> i64 {
    with_state(|s| s.resources.shards_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_pop_total_milli() -> i64 {
    with_state(|s| s.population.total_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_pop_farmers() -> u32 {
    with_state(|s| s.population.farmers)
}

#[no_mangle]
pub extern "C" fn nf_get_pop_miners() -> u32 {
    with_state(|s| s.population.miners)
}

#[no_mangle]
pub extern "C" fn nf_get_pop_soldiers() -> u32 {
    with_state(|s| s.population.soldiers)
}

#[no_mangle]
pub extern "C" fn nf_get_pop_scientists() -> u32 {
    with_state(|s| s.population.scientists)
}

#[no_mangle]
pub extern "C" fn nf_get_alloc_farmers() -> u32 {
    with_state(|s| s.allocation.farmers as u32)
}

#[no_mangle]
pub extern "C" fn nf_get_alloc_miners() -> u32 {
    with_state(|s| s.allocation.miners as u32)
}

#[no_mangle]
pub extern "C" fn nf_get_alloc_soldiers() -> u32 {
    with_state(|s| s.allocation.soldiers as u32)
}

#[no_mangle]
pub extern "C" fn nf_get_wall_health() -> u32 {
    with_state(|s| s.wall_health)
}

#[no_mangle]
pub extern "C" fn nf_get_max_wall_health() -> u32 {
    with_state(|s| s.max_wall_health)
}

#[no_mangle]
pub extern "C" fn nf_get_demon_strength_milli() -> i64 {
    with_state(|s| s.demon_strength_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_hero_level() -> u32 {
    with_state(|s| s.hero.level)
}

#[no_mangle]
pub extern "C" fn nf_get_hero_xp() -> u32 {
    with_state(|s| s.hero.xp)
}

#[no_mangle]
pub extern "C" fn nf_get_hero_might() -> u32 {
    with_state(|s| s.hero.might)
}

#[no_mangle]
pub extern "C" fn nf_get_hero_ready() -> u32 {
    with_state(|s| u32::from(s.hero.status == HeroStatus::Ready))
}

#[no_mangle]
pub extern "C" fn nf_get_hero_cooldown() -> u32 {
    with_state(|s| s.hero.cooldown)
}

#[no_mangle]
pub extern "C" fn nf_get_gate_activity(index: u32) -> u32 {
    with_state(|s| {
        s.hell_gates
            .get(index as usize)
            .map(|g| g.activity as u32)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn nf_get_gate_status(index: u32) -> u32 {
    with_state(|s| {
        s.hell_gates
            .get(index as usize)
            .map(|g| g.status as u32)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn nf_get_active_research() -> i32 {
    with_state(|s| match s.active_research_id {
        Some(id) => id.as_u32() as i32,
        None => -1,
    })
}

#[no_mangle]
pub extern "C" fn nf_get_tech_unlocked_mask() -> u32 {
    with_state(|s| {
        let mut mask = 0u32;
        for id in TechId::ALL {
            if s.techs[id.index()].unlocked {
                mask |= 1u32 << id.index();
            }
        }
        mask
    })
}

#[no_mangle]
pub extern "C" fn nf_get_tech_progress_milli(tech_id: u32) -> i64 {
    if (tech_id as usize) >= NUM_TECHS {
        return 0;
    }
    with_state(|s| s.research_progress_milli[tech_id as usize])
}

#[no_mangle]
pub extern "C" fn nf_get_final_stand_active() -> u32 {
    with_state(|s| u32::from(s.final_stand.active))
}

#[no_mangle]
pub extern "C" fn nf_get_final_stand_turns() -> u32 {
    with_state(|s| s.final_stand.turns_remaining)
}

#[no_mangle]
pub extern "C" fn nf_get_game_over() -> u32 {
    with_state(|s| u32::from(s.game_over))
}

#[no_mangle]
pub extern "C" fn nf_get_victory() -> u32 {
    with_state(|s| u32::from(s.victory))
}

#[no_mangle]
pub extern "C" fn nf_get_invariants_ok() -> u32 {
    with_state(|s| u32::from(validate_invariants(s).is_empty()))
}

#[no_mangle]
pub extern "C" fn nf_get_banish_cost() -> u32 {
    with_state(|s| effective_banish_cost(s).max(0) as u32)
}

// ---------------------------------------------------------------------------
// Calculated Summary Getters ABI
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn nf_get_calc_food_prod() -> i64 {
    with_state(|s| calculate_production(s).food)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_knowledge_milli() -> i64 {
    with_state(|s| calculate_production(s).knowledge_milli)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_wall_repair() -> i64 {
    with_state(|s| calculate_production(s).wall_repair)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_shards() -> i64 {
    with_state(|s| calculate_production(s).shards)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_defense() -> i64 {
    with_state(|s| calculate_defense(s).total_defense)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_soldier_power() -> i64 {
    with_state(|s| calculate_defense(s).soldier_power)
}

#[no_mangle]
pub extern "C" fn nf_get_calc_growth_delta_milli() -> i64 {
    with_state(|s| calculate_growth(s).delta_milli)
}
