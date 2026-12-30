//! Validation of all 11 domain invariants for [`GameState`].

use crate::types::{
    GameState, InvariantViolation, TechId, MAX_EVENT_LOG_LENGTH, MAX_NOTIFICATIONS_LENGTH,
    MAX_POPULATION_MILLI, SCALE,
};

pub fn validate_invariants(state: &GameState) -> Vec<InvariantViolation> {
    let mut v = Vec::new();

    // 1. Turn >= 1
    if state.turn < 1 {
        v.push(InvariantViolation {
            code: "INVALID_TURN",
            message: format!("turn must be >= 1, got {}", state.turn),
        });
    }

    // 2. Resources >= 0
    for (name, val) in [
        ("food", state.resources.food_milli),
        ("wood", state.resources.wood_milli),
        ("shards", state.resources.shards_milli),
    ] {
        if val < 0 {
            v.push(InvariantViolation {
                code: "INVALID_RESOURCE",
                message: format!("resources.{name} must be >= 0, got {val}"),
            });
        }
    }

    // 3. Allocation bounds & sum <= 100
    let af = state.allocation.farmers as u16;
    let am = state.allocation.miners as u16;
    let as_ = state.allocation.soldiers as u16;
    for (name, val) in [("farmers", af), ("miners", am), ("soldiers", as_)] {
        if val > 100 {
            v.push(InvariantViolation {
                code: "INVALID_ALLOCATION_BOUND",
                message: format!("allocation.{name} must be in 0..=100, got {val}"),
            });
        }
    }
    if af + am + as_ > 100 {
        v.push(InvariantViolation {
            code: "INVALID_ALLOCATION_SUM",
            message: format!("allocation sum must be <= 100, got {}", af + am + as_),
        });
    }

    // 4. Population total in [0, MAX_POPULATION]
    if state.population.total_milli < 0 || state.population.total_milli > MAX_POPULATION_MILLI {
        v.push(InvariantViolation {
            code: "INVALID_POP_TOTAL",
            message: format!(
                "population.total_milli must be in 0..={MAX_POPULATION_MILLI}, got {}",
                state.population.total_milli
            ),
        });
    }

    // 5. Role counts sum == floor(total)
    let floor_total = if state.population.total_milli >= 0 {
        (state.population.total_milli / SCALE) as u64
    } else {
        0
    };
    let role_sum = state.population.farmers as u64
        + state.population.miners as u64
        + state.population.soldiers as u64
        + state.population.scientists as u64;
    if state.population.total_milli >= 0 && role_sum != floor_total {
        v.push(InvariantViolation {
            code: "POP_SUM_MISMATCH",
            message: format!("role counts sum ({role_sum}) must equal floor(total) ({floor_total})"),
        });
    }

    // 6. Wall health bounds
    if state.max_wall_health == 0 {
        v.push(InvariantViolation {
            code: "INVALID_MAX_WALL",
            message: "max_wall_health must be > 0".to_string(),
        });
    }
    if state.wall_health > state.max_wall_health {
        v.push(InvariantViolation {
            code: "INVALID_WALL_HEALTH",
            message: format!(
                "wall_health ({}) must be <= max_wall_health ({})",
                state.wall_health, state.max_wall_health
            ),
        });
    }

    // 7. Demon strength >= 0
    if state.demon_strength_milli < 0 {
        v.push(InvariantViolation {
            code: "INVALID_DEMON_STRENGTH",
            message: format!(
                "demon_strength_milli must be >= 0, got {}",
                state.demon_strength_milli
            ),
        });
    }

    // 8. Hero level >= 1
    if state.hero.level < 1 {
        v.push(InvariantViolation {
            code: "INVALID_HERO_LEVEL",
            message: format!("hero.level must be >= 1, got {}", state.hero.level),
        });
    }

    // 9. Active research & tech prerequisite consistency
    if let Some(active_id) = state.active_research_id {
        let active_tech = state.techs[active_id.index()];
        if active_tech.unlocked {
            v.push(InvariantViolation {
                code: "ACTIVE_TECH_ALREADY_UNLOCKED",
                message: format!("active research {:?} is already unlocked", active_id),
            });
        }
        if let Some(prereq) = active_tech.prerequisite {
            if !state.techs[prereq.index()].unlocked {
                v.push(InvariantViolation {
                    code: "ACTIVE_TECH_PREREQ_LOCKED",
                    message: format!("active research {:?} requires {:?}", active_id, prereq),
                });
            }
        }
    }

    for id in TechId::ALL {
        let idx = id.index();
        if state.research_progress_milli[idx] < 0 {
            v.push(InvariantViolation {
                code: "INVALID_RESEARCH_PROGRESS",
                message: format!(
                    "research_progress[{idx}] must be >= 0, got {}",
                    state.research_progress_milli[idx]
                ),
            });
        }
        let tech = state.techs[idx];
        if tech.unlocked {
            if let Some(prereq) = tech.prerequisite {
                if !state.techs[prereq.index()].unlocked {
                    v.push(InvariantViolation {
                        code: "TECH_PREREQ_VIOLATION",
                        message: format!("tech {:?} unlocked without prerequisite {:?}", id, prereq),
                    });
                }
            }
        }
    }

    // 10. Hell gate activity bounds
    for (i, gate) in state.hell_gates.iter().enumerate() {
        if gate.activity > 100 {
            v.push(InvariantViolation {
                code: "INVALID_GATE_ACTIVITY",
                message: format!("hell_gates[{i}].activity must be in 0..=100, got {}", gate.activity),
            });
        }
    }

    // 11. End states
    if state.victory && !state.game_over {
        v.push(InvariantViolation {
            code: "VICTORY_WITHOUT_GAME_OVER",
            message: "victory cannot be true while game_over is false".to_string(),
        });
    }

    // 11. Bounded logs & notifications
    if state.event_log.len() > MAX_EVENT_LOG_LENGTH {
        v.push(InvariantViolation {
            code: "EVENT_LOG_UNBOUNDED",
            message: format!(
                "event_log length ({}) exceeds max ({MAX_EVENT_LOG_LENGTH})",
                state.event_log.len()
            ),
        });
    }
    if state.notifications.len() > MAX_NOTIFICATIONS_LENGTH {
        v.push(InvariantViolation {
            code: "NOTIFICATIONS_UNBOUNDED",
            message: format!(
                "notifications length ({}) exceeds max ({MAX_NOTIFICATIONS_LENGTH})",
                state.notifications.len()
            ),
        });
    }

    v
}
