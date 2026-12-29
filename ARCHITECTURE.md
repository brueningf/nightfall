# NightFall — Architecture & System Proofs

## Layered Architecture

```
src/
├── engine/
│   ├── types.ts         # Readonly domain types, enums, and limits
│   ├── constants.ts     # Single source of truth for balance constants & createInitialState()
│   ├── invariants.ts    # Runtime invariant checker & untrusted payload type guard
│   ├── engine.ts        # Pure, deterministic, immutable state transitions
│   ├── persistence.ts   # Storage-safe, schema-validated save/load layer
│   ├── audio.ts         # Strictly typed Web Audio & music controller
│   └── __tests__/       # Native Node 22 unit, fuzzing, immutability, & persistence proofs
├── components/          # React UI reading projections from src/engine/
├── App.tsx              # Screen router & timeout-safe state container
└── main.tsx             # Entry point wrapped in <ErrorBoundary>
```

## Proven System Invariants

Every valid `GameState` is verified by `validateGameStateInvariants()` in `src/engine/invariants.ts`:

1. `turn` is an integer ≥ 1.
2. `stance` ∈ `{STANDARD, MAN_THE_WALLS, SALLY_FORTH}` and `difficulty` ∈ `{RECRUIT, VETERAN, COMMANDER, LEGEND}`.
3. All `resources` (`food`, `wood`, `shards`) are finite numbers ≥ 0.
4. `allocation` percentages are finite numbers in `[0, 100]` with `farmers + miners + soldiers ≤ 100`.
5. `population.total` is finite in `[0, MAX_POPULATION]`; all role counts are integers ≥ 0 summing to `floor(population.total)`.
6. `0 ≤ wallHealth ≤ maxWallHealth` with `maxWallHealth > 0`, and `demonStrength` is finite ≥ 0.
7. `hero` level ≥ 1 (integer), xp ≥ 0, might ≥ 0, cooldown ≥ 0 (integer).
8. Tech prerequisites are always satisfied for both unlocked technologies and active research.
9. `victory ⇒ gameOver` (impossible to win while the game is still active).
10. `finalStand.turnsRemaining` is an integer ≥ 0.
11. `eventLog.length ≤ 10` and `notifications.length ≤ 20` (bounded memory / storage).

## Executable Proofs

Run with:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

- **Unit tests** (`engine.test.ts`): Verifies every transition, edge case, tech prerequisite chain, defense stance, hero leveling, banish cost, Final Stand victory, wall defeat, and same-turn starvation defeat.
- **Fuzz / Property-based proof** (`invariants.proof.test.ts`): Simulates 1,000 randomized campaigns (up to 60 turns each across all 4 difficulties, including adversarial out-of-bounds allocations) and asserts every invariant holds after every single step.
- **Deep immutability proof**: Deeply freezes `GameState` with `Object.freeze` before every transition to prove zero in-place mutation.
- **Determinism proof**: Confirms identical input sequences yield byte-identical serialized `GameState` outputs.
- **Persistence proof** (`persistence.test.ts`): Confirms lossless round-trips, rejects corrupt/tampered payloads, and never throws when `localStorage` is unavailable or full.
