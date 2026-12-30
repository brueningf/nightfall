//! Pure deterministic fixed-point simulation engine for NightFall.
//!
//! Uses only integer arithmetic (`i64` milli-units with `SCALE = 1_000`) and
//! `i128` intermediates to guarantee identical results across native and
//! `wasm32-unknown-unknown` targets.

use crate::constants::{
    difficulty_growth_rate_milli, ARCANE_STUDIES_MOD_MILLI, BANISH_COST,
    BANISH_COST_ARCANE_MOD_MILLI, BANISH_THREAT_PERCENT_MILLI, BANISH_THREAT_REDUCTION_MILLI,
    BASE_MAX_WALL_HEALTH, BASE_MORTALITY_MILLI, BASE_NATALITY_MILLI, BUILD_YIELD,
    CROP_ROTATION_MOD_MILLI, FARMING_YIELD, FINAL_STAND_INITIAL_THREAT_BOOST_MILLI,
    FINAL_STAND_TURNS, FINAL_STAND_TURN_THREAT_BOOST_MILLI, FOOD_CONSUMPTION_PER_PERSON,
    HEAVY_PLOW_MOD_MILLI, HERO_MIGHT_PER_LEVEL, HERO_XP_PER_HOLD, HERO_XP_PER_LEVEL_MULTIPLIER,
    IGNITION_SHARD_COST, IRON_ARMOR_MOD_MILLI, MAN_WALLS_DEFENSE_MOD_MILLI,
    MAN_WALLS_REPAIR_MOD_MILLI, MASONRY_MOD_MILLI, OBSIDIAN_WALLS_MOD_MILLI, RESEARCH_YIELD,
    SALLY_FORTH_CASUALTY_RATE_MILLI, SALLY_FORTH_DMG_MOD_MILLI, SHARD_YIELD_MILLI,
    SOLDIER_BASE_DEFENSE, STARVATION_DEATH_RATE_MILLI, STEEL_WEAPONS_MOD_MILLI,
    SURPLUS_NATALITY_FACTOR_MILLI,
};
use crate::types::{
    AllocationPolicy, DefenseStance, DefenseSummary, FinalStandState, GameNotification, GameState,
    GrowthSummary, HellGateStatus, HeroStatus, NotificationType, Population, ProductionSummary,
    Tech, TechId, MAX_EVENT_LOG_LENGTH, MAX_NOTIFICATIONS_LENGTH, MAX_POPULATION_MILLI, NUM_TECHS,
    SCALE,
};

/// Multiply two milli-unit values and divide by `SCALE` (floor toward negative infinity for
/// positive values; truncating toward zero matches standard integer scaling).
#[inline]
pub fn mul_milli(a_milli: i64, b_milli: i64) -> i64 {
    ((a_milli as i128 * b_milli as i128) / (SCALE as i128)) as i64
}

/// Floor division of `a * b / denom` using `i128` intermediate.
#[inline]
pub fn mul_div_floor(a: i64, b: i64, denom: i64) -> i64 {
    (a as i128 * b as i128).div_euclid(denom as i128) as i64
}

/// Ceil division of `a * b / denom` using `i128` intermediate.
#[inline]
pub fn mul_div_ceil(a: i64, b: i64, denom: i64) -> i64 {
    let num = a as i128 * b as i128;
    let d = denom as i128;
    let q = num.div_euclid(d);
    let r = num.rem_euclid(d);
    if r != 0 {
        (q + 1) as i64
    } else {
        q as i64
    }
}

fn append_log(existing: &[String], entries: Vec<String>) -> Vec<String> {
    let mut out = entries;
    out.extend(existing.iter().cloned());
    out.truncate(MAX_EVENT_LOG_LENGTH);
    out
}

fn append_notifications(
    existing: &[GameNotification],
    added: Vec<GameNotification>,
) -> Vec<GameNotification> {
    let mut out = existing.to_vec();
    out.extend(added);
    if out.len() > MAX_NOTIFICATIONS_LENGTH {
        let drop_count = out.len() - MAX_NOTIFICATIONS_LENGTH;
        out.drain(0..drop_count);
    }
    out
}

/// Guarantees allocation percentages are integers in `0..=100` summing to `<= 100`.
pub fn normalize_allocation(farmers: i32, miners: i32, soldiers: i32) -> AllocationPolicy {
    let f = farmers.clamp(0, 100) as u8;
    let m = miners.clamp(0, 100 - f as i32) as u8;
    let s = soldiers.clamp(0, 100 - f as i32 - m as i32) as u8;
    AllocationPolicy {
        farmers: f,
        miners: m,
        soldiers: s,
    }
}

/// Computes exact integer role counts summing to `floor(total_milli / SCALE)`.
pub fn calculate_population_breakdown(total_milli: i64, policy: AllocationPolicy) -> Population {
    let safe_total = total_milli.clamp(0, MAX_POPULATION_MILLI);
    let floor_total = (safe_total / SCALE) as u32;
    let alloc = normalize_allocation(
        policy.farmers as i32,
        policy.miners as i32,
        policy.soldiers as i32,
    );

    let farmers = (floor_total as u64 * alloc.farmers as u64 / 100) as u32;
    let miners = (floor_total as u64 * alloc.miners as u64 / 100) as u32;
    let soldiers = (floor_total as u64 * alloc.soldiers as u64 / 100) as u32;
    let scientists = floor_total.saturating_sub(farmers + miners + soldiers);

    Population {
        total_milli: safe_total,
        farmers,
        miners,
        soldiers,
        scientists,
    }
}

pub fn get_food_yield_per_farmer_milli(techs: &[Tech; NUM_TECHS]) -> i64 {
    let mut yield_milli = FARMING_YIELD * SCALE;
    if techs[TechId::CropRotation.index()].unlocked {
        yield_milli = mul_milli(yield_milli, CROP_ROTATION_MOD_MILLI);
    }
    if techs[TechId::HeavyPlow.index()].unlocked {
        yield_milli = mul_milli(yield_milli, HEAVY_PLOW_MOD_MILLI);
    }
    yield_milli
}

pub fn get_knowledge_yield_per_scientist_milli(techs: &[Tech; NUM_TECHS]) -> i64 {
    let mut yield_milli = RESEARCH_YIELD * SCALE;
    if techs[TechId::ArcaneStudies.index()].unlocked {
        yield_milli = mul_milli(yield_milli, ARCANE_STUDIES_MOD_MILLI);
    }
    yield_milli
}

pub fn compute_max_wall_health(techs: &[Tech; NUM_TECHS]) -> u32 {
    let mut max_milli = BASE_MAX_WALL_HEALTH as i64 * SCALE;
    if techs[TechId::Masonry.index()].unlocked {
        max_milli = mul_milli(max_milli, MASONRY_MOD_MILLI);
    }
    if techs[TechId::ObsidianWalls.index()].unlocked {
        max_milli = mul_milli(max_milli, OBSIDIAN_WALLS_MOD_MILLI);
    }
    (max_milli / SCALE).max(1) as u32
}

pub fn effective_banish_cost(state: &GameState) -> i64 {
    let mut cost_milli = BANISH_COST * SCALE;
    if state.techs[TechId::ArcaneStudies.index()].unlocked {
        cost_milli = mul_milli(cost_milli, BANISH_COST_ARCANE_MOD_MILLI);
    }
    (cost_milli / SCALE).max(1)
}

pub fn calculate_production(state: &GameState) -> ProductionSummary {
    let food_yield_milli = get_food_yield_per_farmer_milli(&state.techs);
    let food = (state.population.farmers as i64 * food_yield_milli) / SCALE;

    let mut wall_repair_milli = state.population.miners as i64 * BUILD_YIELD * SCALE;
    if state.techs[TechId::Masonry.index()].unlocked {
        wall_repair_milli = mul_milli(wall_repair_milli, MASONRY_MOD_MILLI);
    }
    if state.techs[TechId::ObsidianWalls.index()].unlocked {
        wall_repair_milli = mul_milli(wall_repair_milli, OBSIDIAN_WALLS_MOD_MILLI);
    }
    if state.stance == DefenseStance::ManTheWalls {
        wall_repair_milli = mul_milli(wall_repair_milli, MAN_WALLS_REPAIR_MOD_MILLI);
    }
    let wall_repair = wall_repair_milli / SCALE;

    let sci_yield_milli = get_knowledge_yield_per_scientist_milli(&state.techs);
    let knowledge_milli = state.population.scientists as i64 * sci_yield_milli;

    let shards = (state.population.miners as i64 * SHARD_YIELD_MILLI) / SCALE;

    ProductionSummary {
        food,
        knowledge_milli,
        wall_repair,
        shards,
    }
}

pub fn calculate_defense(state: &GameState) -> DefenseSummary {
    let mut soldier_power_milli = state.population.soldiers as i64 * SOLDIER_BASE_DEFENSE * SCALE;
    if state.techs[TechId::SteelWeapons.index()].unlocked {
        soldier_power_milli = mul_milli(soldier_power_milli, STEEL_WEAPONS_MOD_MILLI);
    }
    if state.techs[TechId::IronArmor.index()].unlocked {
        soldier_power_milli = mul_milli(soldier_power_milli, IRON_ARMOR_MOD_MILLI);
    }

    let hero_bonus = if state.hero.status == HeroStatus::Ready {
        state.hero.might as i64
    } else {
        0
    };
    let mut total_defense_milli = soldier_power_milli + hero_bonus * SCALE;

    match state.stance {
        DefenseStance::ManTheWalls => {
            total_defense_milli = mul_milli(total_defense_milli, MAN_WALLS_DEFENSE_MOD_MILLI);
        }
        DefenseStance::SallyForth => {
            total_defense_milli = mul_milli(total_defense_milli, SALLY_FORTH_DMG_MOD_MILLI);
        }
        DefenseStance::Standard => {}
    }

    DefenseSummary {
        soldier_power: soldier_power_milli / SCALE,
        hero_bonus,
        total_defense: total_defense_milli / SCALE,
    }
}

pub fn calculate_growth(state: &GameState) -> GrowthSummary {
    let food_yield_milli = get_food_yield_per_farmer_milli(&state.techs);
    let food_produced = (state.population.farmers as i64 * food_yield_milli) / SCALE;
    let food_produced_milli = food_produced * SCALE;
    let food_consumed_milli = state.population.total_milli * FOOD_CONSUMPTION_PER_PERSON;
    let surplus_milli = food_produced_milli - food_consumed_milli;

    let divisor = if state.population.total_milli > 0 {
        state.population.total_milli
    } else {
        SCALE
    };
    let surplus_per_capita_milli = ((surplus_milli as i128) * (SCALE as i128) / (divisor as i128)) as i64;
    let natality_milli =
        BASE_NATALITY_MILLI + mul_milli(surplus_per_capita_milli.max(0), SURPLUS_NATALITY_FACTOR_MILLI);
    let mortality_milli = BASE_MORTALITY_MILLI;

    let mut delta_milli =
        mul_milli(surplus_milli, natality_milli) - mul_milli(state.population.total_milli, mortality_milli);

    let starvation_delta = -mul_milli(state.population.total_milli, STARVATION_DEATH_RATE_MILLI);
    if state.resources.food_milli <= 0 && delta_milli > starvation_delta {
        delta_milli = starvation_delta;
    }

    GrowthSummary {
        food_produced,
        food_consumed_milli,
        surplus_milli,
        natality_milli,
        mortality_milli,
        delta_milli,
    }
}

pub fn can_start_research(state: &GameState, tech_id: TechId) -> bool {
    if state.game_over {
        return false;
    }
    let tech = state.techs[tech_id.index()];
    if tech.unlocked {
        return false;
    }
    if let Some(prereq) = tech.prerequisite {
        if !state.techs[prereq.index()].unlocked {
            return false;
        }
    }
    true
}

pub fn start_research(state: &mut GameState, tech_id: TechId) -> bool {
    if !can_start_research(state, tech_id) {
        return false;
    }
    let name = state.techs[tech_id.index()].name;
    state.active_research_id = Some(tech_id);
    state.event_log = append_log(&state.event_log, vec![format!("Started research on {name}.")]);
    true
}

pub fn set_allocation(state: &mut GameState, farmers: i32, miners: i32, soldiers: i32) {
    state.allocation = normalize_allocation(farmers, miners, soldiers);
    state.population = calculate_population_breakdown(state.population.total_milli, state.allocation);
}

pub fn set_stance(state: &mut GameState, stance: DefenseStance) {
    state.stance = stance;
}

pub fn banish_demons(state: &mut GameState) -> bool {
    if state.game_over {
        return false;
    }
    let cost_milli = effective_banish_cost(state) * SCALE;
    if state.resources.shards_milli < cost_milli {
        return false;
    }
    state.resources.shards_milli -= cost_milli;
    let pct_reduction = mul_milli(state.demon_strength_milli, BANISH_THREAT_PERCENT_MILLI);
    let raw_reduction = BANISH_THREAT_REDUCTION_MILLI.max(pct_reduction);
    let actual_reduction = raw_reduction.min(state.demon_strength_milli);
    state.demon_strength_milli = (state.demon_strength_milli - actual_reduction).max(0);
    let whole = actual_reduction / SCALE;
    let tenth = (actual_reduction % SCALE) / 100;
    let msg = if tenth > 0 {
        format!("Banished the darkness using Shards! Threat reduced by {whole}.{tenth}.")
    } else {
        format!("Banished the darkness using Shards! Threat reduced by {whole}.")
    };
    state.event_log = append_log(&state.event_log, vec![msg]);
    true
}

pub fn ignite_core(state: &mut GameState) -> bool {
    if state.game_over {
        return false;
    }
    if !state.techs[TechId::CoreStabilization.index()].unlocked {
        return false;
    }
    let cost_milli = IGNITION_SHARD_COST * SCALE;
    if state.resources.shards_milli < cost_milli {
        return false;
    }
    if state.final_stand.active {
        return false;
    }
    state.resources.shards_milli -= cost_milli;
    state.final_stand = FinalStandState {
        active: true,
        turns_remaining: FINAL_STAND_TURNS,
    };
    state.demon_strength_milli += FINAL_STAND_INITIAL_THREAT_BOOST_MILLI;
    state.event_log = append_log(
        &state.event_log,
        vec![
            String::from("THE IGNITION PROTOCOL INITIATED!"),
            String::from("The Incendium Core is charging. The Void screams in anger."),
            format!("SURVIVE FOR {FINAL_STAND_TURNS} CYCLES."),
        ],
    );
    true
}

pub fn process_turn(state: &mut GameState) -> bool {
    if state.game_over {
        return false;
    }

    let allocation = normalize_allocation(
        state.allocation.farmers as i32,
        state.allocation.miners as i32,
        state.allocation.soldiers as i32,
    );
    state.allocation = allocation;
    state.population = calculate_population_breakdown(state.population.total_milli, allocation);

    let mut log: Vec<String> = Vec::new();
    let mut new_notifications: Vec<GameNotification> = Vec::new();

    // 1. Production Phase
    let production = calculate_production(state);
    state.resources.food_milli += production.food * SCALE;
    state.resources.shards_milli += production.shards * SCALE;
    // Miners salvage Timber each cycle to keep wood active as a fortification resource.
    state.resources.wood_milli += state.population.miners as i64 * SCALE;

    // Research progress
    if let Some(active_id) = state.active_research_id {
        let idx = active_id.index();
        let current_tech = state.techs[idx];
        let prereq_ok = match current_tech.prerequisite {
            Some(p) => state.techs[p.index()].unlocked,
            None => true,
        };
        if !current_tech.unlocked && prereq_ok {
            let next_progress = state.research_progress_milli[idx] + production.knowledge_milli;
            state.research_progress_milli[idx] = next_progress;

            if next_progress >= current_tech.cost as i64 * SCALE {
                state.techs[idx].unlocked = true;
                state.active_research_id = None;

                // Apply maxWallHealth tech bonuses relative to current max_wall_health
                // so permanent bonuses (e.g. BLUEPRINT event) are preserved.
                if matches!(active_id, TechId::Masonry | TechId::ObsidianWalls) {
                    let old_max = state.max_wall_health;
                    let mult_milli = if active_id == TechId::Masonry {
                        MASONRY_MOD_MILLI
                    } else {
                        OBSIDIAN_WALLS_MOD_MILLI
                    };
                    let new_max = (mul_milli(old_max as i64 * SCALE, mult_milli) / SCALE).max(1) as u32;
                    state.max_wall_health = new_max;
                    let bonus = new_max.saturating_sub(old_max);
                    state.wall_health = state.wall_health.saturating_add(bonus).min(new_max);
                }

                log.push(format!("RESEARCH COMPLETE: {}!", current_tech.name));
                new_notifications.push(GameNotification {
                    id: format!("res-{}-{}", state.turn, active_id.as_u32()),
                    kind: NotificationType::ResearchComplete,
                    title: String::from("RESEARCH COMPLETE"),
                    message: format!("{} has been unlocked.", current_tech.name),
                    turn: state.turn,
                });
            }
        } else {
            state.active_research_id = None;
        }
    }

    // Wall repair
    let repaired = (state.wall_health as i64 + production.wall_repair)
        .clamp(0, state.max_wall_health as i64) as u32;
    state.wall_health = repaired;

    // 2. Consumption Phase
    let food_consumed_milli = state.population.total_milli * FOOD_CONSUMPTION_PER_PERSON;
    state.resources.food_milli = (state.resources.food_milli - food_consumed_milli).max(0);

    // 3. Demon Attack Phase
    let attack_damage = state.demon_strength_milli / SCALE;
    let defense_summary = calculate_defense(state);
    let soldiers_at_sortie = state.population.soldiers;

    if state.stance == DefenseStance::SallyForth && soldiers_at_sortie > 0 {
        let sally_casualties = ((soldiers_at_sortie as i64 * SALLY_FORTH_CASUALTY_RATE_MILLI)
            / SCALE)
            .max(1)
            .min(soldiers_at_sortie as i64);
        let next_total = (state.population.total_milli - sally_casualties * SCALE).max(0);
        state.population = calculate_population_breakdown(next_total, allocation);
        log.push(format!("Sally Forth cost {sally_casualties} soldiers!"));
    }

    let mut injured_this_turn = false;
    let mut sortie_pushback_milli: i64 = 0;
    let net_damage = (attack_damage - defense_summary.total_defense).max(0);
    if net_damage > 0 {
        state.wall_health = state.wall_health.saturating_sub(net_damage as u32);
        log.push(format!("Demons attacked! Walls took {net_damage} damage."));
        new_notifications.push(GameNotification {
            id: format!("att-{}", state.turn),
            kind: NotificationType::Attack,
            title: String::from("UNDER ATTACK"),
            message: format!("The walls took {net_damage} damage from the void swarm."),
            turn: state.turn,
        });

        let heavy_damage_threshold = (state.max_wall_health as i64 / 5).max(15);
        let failed_sally = state.stance == DefenseStance::SallyForth && net_damage > 0;
        if (net_damage >= heavy_damage_threshold || failed_sally)
            && state.hero.status == HeroStatus::Ready
        {
            state.hero.status = HeroStatus::Recovering;
            state.hero.cooldown = 2;
            injured_this_turn = true;
            log.push(String::from("Commander wounded! Recovering for 2 cycles."));
        }
    } else {
        log.push(String::from("Defenders held the line!"));
        if state.stance == DefenseStance::SallyForth && soldiers_at_sortie > 0 {
            let pushback = (soldiers_at_sortie / 2).max(1) as i64;
            sortie_pushback_milli = pushback * SCALE;
            log.push(format!("Sortie thinned the Void swarm by {pushback}!"));
        }
        state.hero.xp = state.hero.xp.saturating_add(HERO_XP_PER_HOLD);
        while state.hero.xp >= state.hero.level.saturating_mul(HERO_XP_PER_LEVEL_MULTIPLIER) {
            let threshold = state.hero.level.saturating_mul(HERO_XP_PER_LEVEL_MULTIPLIER);
            state.hero.xp -= threshold;
            state.hero.level = state.hero.level.saturating_add(1);
            state.hero.might = state.hero.might.saturating_add(HERO_MIGHT_PER_LEVEL);
            log.push(format!("Commander leveled up to {}!", state.hero.level));
        }
    }

    if !injured_this_turn && state.hero.cooldown > 0 {
        state.hero.cooldown -= 1;
        if state.hero.cooldown == 0 && state.hero.status == HeroStatus::Recovering {
            state.hero.status = HeroStatus::Ready;
            log.push(String::from("Commander returns to the ramparts!"));
        }
    }

    // 4. Update Demon Strength (difficulty-scaled compound growth)
    let growth_rate_milli = difficulty_growth_rate_milli(state.difficulty);
    let flat_growth_milli = 2 * SCALE + (state.turn as i64) * 500;
    let base_demon_milli = (state.demon_strength_milli - sortie_pushback_milli).max(0);
    let mut demon_strength_milli = mul_milli(
        base_demon_milli + flat_growth_milli,
        SCALE + growth_rate_milli,
    );
    let max_reduction = mul_milli(demon_strength_milli, 100); // 10%
    let sci_reduction = state.population.scientists as i64 * 5; // 0.005 * SCALE
    let reduction = max_reduction.min(sci_reduction);
    demon_strength_milli = (demon_strength_milli - reduction).max(0);
    state.demon_strength_milli = demon_strength_milli;

    // 5. Population Growth
    let growth = calculate_growth(state);
    let raw_next_pop = (state.population.total_milli + growth.delta_milli).clamp(0, MAX_POPULATION_MILLI);
    let next_pop_total = if raw_next_pop < SCALE { 0 } else { raw_next_pop };
    state.population = calculate_population_breakdown(next_pop_total, allocation);

    if growth.delta_milli > 100 {
        let whole = growth.delta_milli / SCALE;
        let tenth = (growth.delta_milli % SCALE) / 100;
        log.push(format!("Population grew by {whole}.{tenth}"));
    } else if growth.delta_milli < -100 {
        let abs_d = growth.delta_milli.abs();
        let whole = abs_d / SCALE;
        let tenth = (abs_d % SCALE) / 100;
        log.push(format!("Population declined by {whole}.{tenth}"));
    }

    // 6. Game Over / Victory Checks
    let mut game_over = false;
    let mut victory = false;

    if state.wall_health == 0 {
        log.push(String::from("The walls have fallen."));
        game_over = true;
    }
    if state.population.total_milli <= 0 {
        state.population = calculate_population_breakdown(0, allocation);
        log.push(String::from("Everyone is dead."));
        game_over = true;
    }

    // 7. Final Stand Logic
    if state.final_stand.active {
        let turns_remaining = state.final_stand.turns_remaining.saturating_sub(1);
        state.demon_strength_milli += FINAL_STAND_TURN_THREAT_BOOST_MILLI;
        state.final_stand = FinalStandState {
            active: true,
            turns_remaining,
        };

        if turns_remaining == 0 {
            if state.wall_health > 0 && state.population.total_milli > 0 {
                victory = true;
                game_over = true;
                let mut prefix = vec![
                    String::from("CORE IGNITION SUCCESSFUL!"),
                    String::from("The Incendium Core flares to life, bathing the world in holy fire."),
                    String::from("The shadows burn away. You have reclaimed the dawn."),
                ];
                prefix.append(&mut log);
                log = prefix;
                new_notifications.push(GameNotification {
                    id: format!("vic-{}", state.turn),
                    kind: NotificationType::Victory,
                    title: String::from("DAWN HAS COME"),
                    message: String::from("The Incendium Core has been stabilized!"),
                    turn: state.turn,
                });
            }
        } else {
            log.insert(0, format!("CORE IGNITION: {turns_remaining} Cycles remaining..."));
        }
    }

    // 8. Living Hell Gates Progression
    let threat_int = (state.demon_strength_milli / SCALE).max(0);
    let fs_active = state.final_stand.active;
    for gate in &mut state.hell_gates {
        let old_status = gate.status;
        let raw_activity = if gate.distance <= 60 {
            10 + threat_int * 2 + if fs_active { 35 } else { 0 }
        } else {
            threat_int + if fs_active { 40 } else { 0 }
        };
        let activity = raw_activity.clamp(0, 100) as u8;
        let new_status = if fs_active || activity >= 75 {
            HellGateStatus::Erupting
        } else if activity >= 25 {
            HellGateStatus::Active
        } else {
            HellGateStatus::Dormant
        };
        gate.activity = activity;
        gate.status = new_status;
        if new_status != old_status {
            match new_status {
                HellGateStatus::Active => log.push(format!("{} has awakened (ACTIVE)!", gate.name)),
                HellGateStatus::Erupting => log.push(format!("{} is ERUPTING!", gate.name)),
                HellGateStatus::Dormant => {}
            }
        }
    }

    // 9. Gentle research reminder on turn 2
    if state.turn == 2 && state.active_research_id.is_none() && state.population.scientists > 0 {
        let has_researchable = TechId::ALL.iter().any(|&tid| can_start_research(state, tid));
        if has_researchable {
            log.push(String::from(
                "Tip: Scientists stand idle. Choose a technology to research!",
            ));
        }
    }

    // 10. Update Intelligence
    let scout_min = mul_div_floor(state.demon_strength_milli, 900, SCALE * SCALE);
    let scout_max = mul_div_ceil(state.demon_strength_milli, 1_200, SCALE * SCALE);
    let scout_report = format!("Scouts report {scout_min}-{scout_max} demons gathering.");
    log.push(scout_report.clone());

    state.turn += 1;
    state.scout_report = scout_report;
    state.event_log = append_log(&state.event_log, log);
    state.notifications = append_notifications(&state.notifications, new_notifications);
    state.game_over = game_over;
    state.victory = victory;

    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::create_initial_state;
    use crate::invariants::validate_invariants;
    use crate::types::Difficulty;

    /// Deterministic xorshift64 PRNG for property / fuzz tests.
    struct Rng(u64);

    impl Rng {
        fn next_u64(&mut self) -> u64 {
            let mut x = self.0;
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            self.0 = x;
            x
        }

        fn gen_range(&mut self, upper: u64) -> u64 {
            self.next_u64() % upper
        }
    }

    #[test]
    fn initial_state_satisfies_all_invariants() {
        for diff in [
            Difficulty::Recruit,
            Difficulty::Veteran,
            Difficulty::Commander,
            Difficulty::Legend,
        ] {
            let state = create_initial_state(diff);
            let v = validate_invariants(&state);
            assert!(v.is_empty(), "violations for {:?}: {:?}", diff, v);
        }
    }

    #[test]
    fn steel_weapons_and_iron_armor_match_spec() {
        let mut s = create_initial_state(Difficulty::Veteran);
        set_allocation(&mut s, 0, 0, 100);
        assert_eq!(s.population.soldiers, 10);
        let base = calculate_defense(&s);
        assert_eq!(base.soldier_power, 20);

        s.techs[TechId::SteelWeapons.index()].unlocked = true;
        let steel = calculate_defense(&s);
        assert_eq!(steel.soldier_power, 25); // +25%

        s.techs[TechId::IronArmor.index()].unlocked = true;
        let iron = calculate_defense(&s);
        assert_eq!(iron.soldier_power, 30); // 25 * 1.2 = 30
    }

    #[test]
    fn masonry_and_obsidian_boost_repair_and_max_wall_health() {
        let mut s = create_initial_state(Difficulty::Recruit);
        set_allocation(&mut s, 0, 100, 0);
        let base_prod = calculate_production(&s);
        assert_eq!(base_prod.wall_repair, 50); // 10 miners * 5
        assert_eq!(compute_max_wall_health(&s.techs), 100);

        s.techs[TechId::Masonry.index()].unlocked = true;
        assert_eq!(compute_max_wall_health(&s.techs), 125); // +25%
        assert_eq!(calculate_production(&s).wall_repair, 62); // floor(50 * 1.25)

        s.techs[TechId::ObsidianWalls.index()].unlocked = true;
        assert_eq!(compute_max_wall_health(&s.techs), 187); // floor(125 * 1.5)
        assert_eq!(calculate_production(&s).wall_repair, 93); // floor(62.5 * 1.5)
    }

    #[test]
    fn arcane_studies_boosts_science_and_reduces_banish_cost() {
        let mut s = create_initial_state(Difficulty::Veteran);
        assert_eq!(effective_banish_cost(&s), 100);
        let base_k = calculate_production(&s).knowledge_milli;
        assert_eq!(base_k, 10_000); // 2 scientists * 5

        s.techs[TechId::ArcaneStudies.index()].unlocked = true;
        assert_eq!(effective_banish_cost(&s), 80); // -20%
        assert_eq!(calculate_production(&s).knowledge_milli, 12_500); // +25%
    }

    #[test]
    fn banish_and_final_stand_victory_flow() {
        let mut s = create_initial_state(Difficulty::Recruit);
        s.techs[TechId::CoreStabilization.index()].unlocked = true;
        s.resources.shards_milli = 2_500 * SCALE;
        assert!(banish_demons(&mut s));
        assert_eq!(s.resources.shards_milli, 2_400 * SCALE);
        assert_eq!(s.demon_strength_milli, 0); // min 5 banished from starting 5

        // Verify percentage scaling at high threat (12% of 100 = 12 > min 5)
        s.demon_strength_milli = 100 * SCALE;
        assert!(banish_demons(&mut s));
        assert_eq!(s.demon_strength_milli, 88 * SCALE);
        assert!(s.event_log[0].contains("12"));

        assert!(ignite_core(&mut s));
        assert!(s.final_stand.active);
        assert_eq!(s.final_stand.turns_remaining, FINAL_STAND_TURNS);

        // Give huge wall and food so we survive the 10-turn Final Stand
        s.wall_health = 100_000;
        s.max_wall_health = 100_000;
        s.resources.food_milli = 100_000 * SCALE;
        set_allocation(&mut s, 50, 0, 50);

        for _ in 0..FINAL_STAND_TURNS {
            assert!(process_turn(&mut s));
            let v = validate_invariants(&s);
            assert!(v.is_empty(), "invariant violation: {:?}", v);
        }
        assert!(s.game_over);
        assert!(s.victory);
    }

    #[test]
    fn starting_allocation_activates_all_roles() {
        let s = create_initial_state(Difficulty::Veteran);
        assert_eq!(s.allocation.farmers, 40);
        assert_eq!(s.allocation.miners, 20);
        assert_eq!(s.allocation.soldiers, 20);
        assert_eq!(s.population.farmers, 4);
        assert_eq!(s.population.miners, 2);
        assert_eq!(s.population.soldiers, 2);
        assert_eq!(s.population.scientists, 2);
    }

    #[test]
    fn sally_forth_always_incurs_casualties_and_pushes_back_swarm_on_hold() {
        let mut s = create_initial_state(Difficulty::Recruit);
        set_stance(&mut s, DefenseStance::SallyForth);
        s.demon_strength_milli = 10 * SCALE;
        let initial_total = s.population.total_milli;
        assert!(process_turn(&mut s));
        // 2 soldiers -> max(1, floor(2 * 0.08)) = 1 casualty
        assert!(s.event_log.iter().any(|l| l.contains("Sally Forth cost 1 soldiers!")));
        assert!(s.event_log.iter().any(|l| l.contains("Sortie thinned the Void swarm by 1!")));
        assert!(s.population.total_milli < initial_total + 2 * SCALE);
    }

    #[test]
    fn hero_xp_carries_over_and_recovers_after_heavy_damage() {
        let mut s = create_initial_state(Difficulty::Recruit);
        s.demon_strength_milli = 0;
        s.hero.xp = 95;
        assert!(process_turn(&mut s));
        assert_eq!(s.hero.level, 2);
        assert_eq!(s.hero.might, 15);
        assert_eq!(s.hero.xp, 5); // carryover: 95 + 10 - 100 = 5

        // Trigger heavy damage (>= max(15, 100/5) = 20)
        s.demon_strength_milli = 50 * SCALE;
        assert!(process_turn(&mut s));
        assert_eq!(s.hero.status, HeroStatus::Recovering);
        assert_eq!(s.hero.cooldown, 2);
        assert!(s.event_log.iter().any(|l| l.contains("Commander wounded!")));

        // Next turn: cooldown 2 -> 1, still recovering
        s.demon_strength_milli = 0;
        assert!(process_turn(&mut s));
        assert_eq!(s.hero.status, HeroStatus::Recovering);
        assert_eq!(s.hero.cooldown, 1);

        // Following turn: cooldown 1 -> 0, ready again
        assert!(process_turn(&mut s));
        assert_eq!(s.hero.status, HeroStatus::Ready);
        assert_eq!(s.hero.cooldown, 0);
        assert!(s.event_log.iter().any(|l| l.contains("Commander returns to the ramparts!")));
    }

    #[test]
    fn starvation_enforces_minimum_death_rate_even_when_declining() {
        let mut s = create_initial_state(Difficulty::Recruit);
        s.resources.food_milli = 0;
        set_allocation(&mut s, 0, 0, 100); // 0 farmers -> natural delta is -0.5 (5%)
        let g = calculate_growth(&s);
        // Should be clamped down to at most -10% (-1.0)
        assert!(g.delta_milli <= -SCALE, "expected <= -1000, got {}", g.delta_milli);
    }

    #[test]
    fn hell_gates_progress_with_threat_and_final_stand() {
        let mut s = create_initial_state(Difficulty::Commander);
        s.demon_strength_milli = 10 * SCALE;
        s.wall_health = 10_000;
        s.max_wall_health = 10_000;
        assert!(process_turn(&mut s));
        assert_eq!(s.hell_gates[0].status, HellGateStatus::Active);
        assert!(s.event_log.iter().any(|l| l.contains("Gate of Cinders has awakened")));

        s.final_stand.active = true;
        s.final_stand.turns_remaining = 5;
        assert!(process_turn(&mut s));
        assert_eq!(s.hell_gates[0].status, HellGateStatus::Erupting);
        assert_eq!(s.hell_gates[1].status, HellGateStatus::Erupting);
    }

    #[test]
    fn deterministic_replay_matches_exactly() {
        let run = || {
            let mut s = create_initial_state(Difficulty::Commander);
            start_research(&mut s, TechId::CropRotation);
            for t in 0..25 {
                let f = ((t * 17) % 60) as i32;
                let m = ((t * 11) % 30) as i32;
                let sol = ((t * 13) % 40) as i32;
                set_allocation(&mut s, f, m, sol);
                let stance = DefenseStance::from_u32(t % 3).unwrap();
                set_stance(&mut s, stance);
                let _ = process_turn(&mut s);
            }
            s
        };
        assert_eq!(run(), run());
    }

    #[test]
    fn randomized_campaigns_preserve_all_invariants() {
        let mut rng = Rng(0xDEAD_BEEF_CAFE_BABEu64);
        let diffs = [
            Difficulty::Recruit,
            Difficulty::Veteran,
            Difficulty::Commander,
            Difficulty::Legend,
        ];

        for campaign in 0..1_000u64 {
            let diff = diffs[rng.gen_range(4) as usize];
            let mut s = create_initial_state(diff);
            let steps = 15 + rng.gen_range(45);

            for _ in 0..steps {
                if s.game_over {
                    break;
                }
                match rng.gen_range(6) {
                    0 => {
                        let f = rng.gen_range(120) as i32 - 10;
                        let m = rng.gen_range(120) as i32 - 10;
                        let sol = rng.gen_range(120) as i32 - 10;
                        set_allocation(&mut s, f, m, sol);
                    }
                    1 => {
                        let stance = DefenseStance::from_u32(rng.gen_range(3) as u32).unwrap();
                        set_stance(&mut s, stance);
                    }
                    2 => {
                        let tid = TechId::from_u32(rng.gen_range(NUM_TECHS as u64) as u32).unwrap();
                        let _ = start_research(&mut s, tid);
                    }
                    3 => {
                        let _ = banish_demons(&mut s);
                    }
                    4 => {
                        let _ = ignite_core(&mut s);
                    }
                    _ => {
                        let _ = process_turn(&mut s);
                    }
                }
                let violations = validate_invariants(&s);
                assert!(
                    violations.is_empty(),
                    "campaign {campaign} violated invariants: {:?}",
                    violations
                );
            }
        }
    }
}
