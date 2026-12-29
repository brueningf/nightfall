use crate::types::{
    AllocationPolicy, DefenseStance, Difficulty, FinalStandState, GameState, HellGate,
    HellGateStatus, Hero, HeroStatus, Population, Resources, Tech, TechId, NUM_TECHS, SCALE,
};

pub const FOOD_CONSUMPTION_PER_PERSON: i64 = 1;
pub const FARMING_YIELD: i64 = 5;
pub const BUILD_YIELD: i64 = 5;
pub const RESEARCH_YIELD: i64 = 5;
pub const SHARD_YIELD_MILLI: i64 = 500; // 0.5
pub const SOLDIER_BASE_DEFENSE: i64 = 2;

pub const MAN_WALLS_DEFENSE_MOD_MILLI: i64 = 1_500; // 1.5
pub const MAN_WALLS_REPAIR_MOD_MILLI: i64 = 500; // 0.5
pub const SALLY_FORTH_DMG_MOD_MILLI: i64 = 2_000; // 2.0
pub const SALLY_FORTH_CASUALTY_RATE_MILLI: i64 = 80; // 0.08

pub const BANISH_COST: i64 = 100;
pub const BANISH_COST_ARCANE_MOD_MILLI: i64 = 800; // -20% cost with Arcane Studies
pub const BANISH_THREAT_REDUCTION_MILLI: i64 = 5_000; // minimum 5.0
pub const BANISH_THREAT_PERCENT_MILLI: i64 = 120; // 12% of current demon_strength

pub const IGNITION_SHARD_COST: i64 = 2_000;
pub const FINAL_STAND_TURNS: u32 = 10;
pub const FINAL_STAND_INITIAL_THREAT_BOOST_MILLI: i64 = 20_000; // 20.0
pub const FINAL_STAND_TURN_THREAT_BOOST_MILLI: i64 = 5_000; // 5.0

pub const HERO_XP_PER_HOLD: u32 = 10;
pub const HERO_XP_PER_LEVEL_MULTIPLIER: u32 = 100;
pub const HERO_MIGHT_PER_LEVEL: u32 = 5;

pub const BASE_NATALITY_MILLI: i64 = 150; // 0.15
pub const SURPLUS_NATALITY_FACTOR_MILLI: i64 = 50; // 0.05
pub const BASE_MORTALITY_MILLI: i64 = 50; // 0.05
pub const STARVATION_DEATH_RATE_MILLI: i64 = 100; // 0.10

pub const CROP_ROTATION_MOD_MILLI: i64 = 1_250; // +25% food
pub const HEAVY_PLOW_MOD_MILLI: i64 = 1_250; // +25% food
pub const MASONRY_MOD_MILLI: i64 = 1_250; // +25% repair & maxWallHealth
pub const OBSIDIAN_WALLS_MOD_MILLI: i64 = 1_500; // +50% repair & maxWallHealth
pub const STEEL_WEAPONS_MOD_MILLI: i64 = 1_250; // +25% soldier power
pub const IRON_ARMOR_MOD_MILLI: i64 = 1_200; // +20% soldier power/defense
pub const ARCANE_STUDIES_MOD_MILLI: i64 = 1_250; // +25% science

pub const BASE_MAX_WALL_HEALTH: u32 = 100;

pub const fn difficulty_growth_rate_milli(difficulty: Difficulty) -> i64 {
    match difficulty {
        Difficulty::Recruit => 20,    // 0.02
        Difficulty::Veteran => 50,    // 0.05
        Difficulty::Commander => 80,  // 0.08
        Difficulty::Legend => 120,    // 0.12
    }
}

pub fn create_initial_techs() -> [Tech; NUM_TECHS] {
    [
        Tech {
            id: TechId::CropRotation,
            name: "Hydroponic Synthesis",
            description: "+25% Food Production (Tier 1)",
            cost: 50,
            unlocked: false,
            prerequisite: None,
        },
        Tech {
            id: TechId::Masonry,
            name: "Ferrocrete Walls",
            description: "+25% Wall Repair & Max Health (Tier 1)",
            cost: 80,
            unlocked: false,
            prerequisite: None,
        },
        Tech {
            id: TechId::SteelWeapons,
            name: "Plasma Rifles",
            description: "+25% Soldier Damage (Tier 1)",
            cost: 100,
            unlocked: false,
            prerequisite: None,
        },
        Tech {
            id: TechId::ArcaneStudies,
            name: "Void Theory",
            description: "+25% Scientist Output & -20% Banish Cost (Tier 1)",
            cost: 150,
            unlocked: false,
            prerequisite: None,
        },
        Tech {
            id: TechId::HeavyPlow,
            name: "Atmospheric Condensers",
            description: "+25% Food Production (Tier 2)",
            cost: 120,
            unlocked: false,
            prerequisite: Some(TechId::CropRotation),
        },
        Tech {
            id: TechId::IronArmor,
            name: "Plasteel Plating",
            description: "+20% Defense (Tier 2)",
            cost: 120,
            unlocked: false,
            prerequisite: Some(TechId::SteelWeapons),
        },
        Tech {
            id: TechId::ObsidianWalls,
            name: "Obsidian Composites",
            description: "+50% Wall Repair & Max Health (Tier 2)",
            cost: 150,
            unlocked: false,
            prerequisite: Some(TechId::Masonry),
        },
        Tech {
            id: TechId::CoreStabilization,
            name: "The Ignition Protocol",
            description: "Reignite the Incendium Core. Requires 2000 Shards. Starts THE FINAL STAND.",
            cost: 500,
            unlocked: false,
            prerequisite: None,
        },
    ]
}

pub fn create_initial_hell_gates() -> Vec<HellGate> {
    vec![
        HellGate {
            id: "g1",
            name: "Gate of Cinders",
            distance: 50,
            activity: 10,
            status: HellGateStatus::Dormant,
        },
        HellGate {
            id: "g2",
            name: "Abyssal Rift",
            distance: 120,
            activity: 0,
            status: HellGateStatus::Dormant,
        },
    ]
}

pub fn create_initial_state(difficulty: Difficulty) -> GameState {
    GameState {
        turn: 1,
        stance: DefenseStance::Standard,
        resources: Resources {
            food_milli: 100 * SCALE,
            wood_milli: 50 * SCALE,
            shards_milli: 0,
        },
        population: Population {
            total_milli: 10 * SCALE,
            farmers: 4,
            miners: 2,
            soldiers: 2,
            scientists: 2,
        },
        allocation: AllocationPolicy {
            farmers: 40,
            miners: 20,
            soldiers: 20,
        },
        active_research_id: None,
        research_progress_milli: [0; NUM_TECHS],
        hell_gates: create_initial_hell_gates(),
        hero: Hero {
            level: 1,
            xp: 0,
            might: 10,
            status: HeroStatus::Ready,
            cooldown: 0,
        },
        techs: create_initial_techs(),
        wall_health: BASE_MAX_WALL_HEALTH,
        max_wall_health: BASE_MAX_WALL_HEALTH,
        demon_strength_milli: 5 * SCALE,
        scout_report: String::from("Scouts report minimal activity."),
        event_log: vec![
            String::from("The Long Night has begun. Survive."),
            String::from("Welcome to NightFall."),
        ],
        game_over: false,
        victory: false,
        difficulty,
        final_stand: FinalStandState {
            active: false,
            turns_remaining: 0,
        },
        notifications: Vec::new(),
    }
}
