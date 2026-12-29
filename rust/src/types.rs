//! Core domain types for the deterministic fixed-point NightFall engine.
//!
//! All fractional quantities use signed 64-bit integer milli-units where
//! `SCALE = 1_000` represents `1.0`. No floating-point types are used anywhere
//! in simulation state or transitions.

pub const SCALE: i64 = 1_000;
pub const MAX_POPULATION: u32 = 1_000;
pub const MAX_POPULATION_MILLI: i64 = (MAX_POPULATION as i64) * SCALE;
pub const MAX_EVENT_LOG_LENGTH: usize = 10;
pub const MAX_NOTIFICATIONS_LENGTH: usize = 20;
pub const NUM_TECHS: usize = 8;

/// Clamped integer percentage in `0..=100`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Percentage(u8);

impl Percentage {
    pub const ZERO: Self = Self(0);
    pub const HUNDRED: Self = Self(100);

    pub fn new(raw: i32) -> Self {
        Self(raw.clamp(0, 100) as u8)
    }

    pub fn get(self) -> u8 {
        self.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Resources {
    pub food_milli: i64,
    pub wood_milli: i64,
    pub shards_milli: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AllocationPolicy {
    pub farmers: u8,
    pub miners: u8,
    pub soldiers: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Population {
    pub total_milli: i64,
    pub farmers: u32,
    pub miners: u32,
    pub soldiers: u32,
    pub scientists: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum HellGateStatus {
    Dormant = 0,
    Active = 1,
    Erupting = 2,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HellGate {
    pub id: &'static str,
    pub name: &'static str,
    pub distance: u32,
    pub activity: u8,
    pub status: HellGateStatus,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum DefenseStance {
    Standard = 0,
    ManTheWalls = 1,
    SallyForth = 2,
}

impl DefenseStance {
    pub fn from_u32(v: u32) -> Option<Self> {
        match v {
            0 => Some(Self::Standard),
            1 => Some(Self::ManTheWalls),
            2 => Some(Self::SallyForth),
            _ => None,
        }
    }

    pub fn as_u32(self) -> u32 {
        self as u32
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum HeroStatus {
    Ready = 0,
    Recovering = 1,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Hero {
    pub level: u32,
    pub xp: u32,
    pub might: u32,
    pub status: HeroStatus,
    pub cooldown: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[repr(u8)]
pub enum TechId {
    CropRotation = 0,
    Masonry = 1,
    SteelWeapons = 2,
    ArcaneStudies = 3,
    HeavyPlow = 4,
    IronArmor = 5,
    ObsidianWalls = 6,
    CoreStabilization = 7,
}

impl TechId {
    pub const ALL: [TechId; NUM_TECHS] = [
        TechId::CropRotation,
        TechId::Masonry,
        TechId::SteelWeapons,
        TechId::ArcaneStudies,
        TechId::HeavyPlow,
        TechId::IronArmor,
        TechId::ObsidianWalls,
        TechId::CoreStabilization,
    ];

    pub fn index(self) -> usize {
        self as usize
    }

    pub fn from_u32(v: u32) -> Option<Self> {
        match v {
            0 => Some(Self::CropRotation),
            1 => Some(Self::Masonry),
            2 => Some(Self::SteelWeapons),
            3 => Some(Self::ArcaneStudies),
            4 => Some(Self::HeavyPlow),
            5 => Some(Self::IronArmor),
            6 => Some(Self::ObsidianWalls),
            7 => Some(Self::CoreStabilization),
            _ => None,
        }
    }

    pub fn as_u32(self) -> u32 {
        self as u32
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Tech {
    pub id: TechId,
    pub name: &'static str,
    pub description: &'static str,
    pub cost: u32,
    pub unlocked: bool,
    pub prerequisite: Option<TechId>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum NotificationType {
    ResearchComplete = 0,
    Attack = 1,
    Victory = 2,
    Defeat = 3,
    Generic = 4,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GameNotification {
    pub id: String,
    pub kind: NotificationType,
    pub title: String,
    pub message: String,
    pub turn: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Difficulty {
    Recruit = 0,
    Veteran = 1,
    Commander = 2,
    Legend = 3,
}

impl Difficulty {
    pub fn from_u32(v: u32) -> Option<Self> {
        match v {
            0 => Some(Self::Recruit),
            1 => Some(Self::Veteran),
            2 => Some(Self::Commander),
            3 => Some(Self::Legend),
            _ => None,
        }
    }

    pub fn as_u32(self) -> u32 {
        self as u32
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FinalStandState {
    pub active: bool,
    pub turns_remaining: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GameState {
    pub turn: u32,
    pub stance: DefenseStance,
    pub resources: Resources,
    pub population: Population,
    pub allocation: AllocationPolicy,
    pub active_research_id: Option<TechId>,
    pub research_progress_milli: [i64; NUM_TECHS],
    pub hell_gates: Vec<HellGate>,
    pub hero: Hero,
    pub techs: [Tech; NUM_TECHS],
    pub wall_health: u32,
    pub max_wall_health: u32,
    pub demon_strength_milli: i64,
    pub scout_report: String,
    pub event_log: Vec<String>,
    pub game_over: bool,
    pub victory: bool,
    pub difficulty: Difficulty,
    pub final_stand: FinalStandState,
    pub notifications: Vec<GameNotification>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ProductionSummary {
    pub food: i64,
    pub knowledge_milli: i64,
    pub wall_repair: i64,
    pub shards: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DefenseSummary {
    pub soldier_power: i64,
    pub hero_bonus: i64,
    pub total_defense: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct GrowthSummary {
    pub food_produced: i64,
    pub food_consumed_milli: i64,
    pub surplus_milli: i64,
    pub natality_milli: i64,
    pub mortality_milli: i64,
    pub delta_milli: i64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct InvariantViolation {
    pub code: &'static str,
    pub message: String,
}
