import React from 'react';
import type { CycleEvent } from '../engine/progression';

interface CycleEventModalProps {
    event: CycleEvent;
    turn: number;
    wood?: number;
    onChoose: (choiceId: 'A' | 'B') => void;
}

export const CycleEventModal: React.FC<CycleEventModalProps> = ({ event, turn, wood = 0, onChoose }) => {
    return (
        <div
            className="absolute inset-0 z-50 bg-[#07070c]/90 flex items-center justify-center p-4 font-mono"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cycle-event-title"
        >
            <div className="w-full max-w-[360px] pixel-panel bg-[#141422] border-2 border-[#ffd94a] p-4 flex flex-col gap-3">
                <div className="flex justify-between items-center border-b-2 border-[#3a3d56] pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffd94a]">
                        SOL {turn} // DISPATCH
                    </span>
                    <span className="w-2.5 h-2.5 bg-[#f48c25]" aria-hidden="true" />
                </div>

                <div>
                    <h3
                        id="cycle-event-title"
                        className="m-0 text-sm font-bold uppercase tracking-[0.14em] text-[#e8eef5] mb-1.5"
                    >
                        {event.title}
                    </h3>
                    <p className="m-0 text-xs text-[#8b9bb4] leading-relaxed">{event.description}</p>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                    {event.choices.map((choice, idx) => (
                        <button
                            key={choice.id}
                            type="button"
                            onClick={() => onChoose(choice.id)}
                            className={`pixel-btn w-full p-2.5 text-left flex flex-col gap-0.5 rounded-none border-2 cursor-pointer ${
                                idx === 0
                                    ? 'bg-[#1e6b4f] border-[#33d6a6] text-[#e8eef5] hover:bg-[#33d6a6] hover:text-[#07070c]'
                                    : 'bg-[#232338] border-[#5a607a] text-[#e8eef5] hover:bg-[#f48c25] hover:border-[#ffd94a] hover:text-[#07070c]'
                            }`}
                        >
                            <span className="text-xs font-bold uppercase tracking-wider">
                                [{choice.id}] {choice.label}
                            </span>
                            <span className="text-[10px] font-bold uppercase opacity-90">
                                {event.id === 'CONDUITS' && choice.id === 'A' && wood < 20
                                    ? 'INSUFFICIENT TIMBER (20 REQ) · PENALTY: -10 FOOD'
                                    : choice.effectText}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
