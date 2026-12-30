import React from 'react';

interface EventLogProps {
    logs: readonly string[];
    embedded?: boolean;
}

function getLogColor(entry: string): string {
    const upper = entry.toUpperCase();
    if (
        upper.includes('ATTACK') ||
        upper.includes('BREACH') ||
        upper.includes('DEAD') ||
        upper.includes('STARV') ||
        upper.includes('CASUALT') ||
        upper.includes('DEMON') ||
        upper.includes('VOID') ||
        upper.includes('ERUPT')
    ) {
        return 'text-[#e03c28]';
    }
    if (upper.includes('IGNITION') || upper.includes('LEVEL') || upper.includes('FINAL STAND')) {
        return 'text-[#ffd94a]';
    }
    if (upper.includes('RESEARCH') || upper.includes('UNLOCK') || upper.includes('COMPLETE')) {
        return 'text-[#33d6a6]';
    }
    if (upper.includes('BANISH') || upper.includes('SHARD') || upper.includes('PURGE')) {
        return 'text-[#cc33aa]';
    }
    return 'text-[#8b9bb4]';
}

export const EventLog: React.FC<EventLogProps> = ({ logs, embedded }) => {
    return (
        <div
            className={`flex-1 min-h-0 flex flex-col bg-[#07070c] overflow-hidden font-mono ${
                embedded ? '' : 'border-2 border-[#3a3d56] rounded-none shadow-[2px_2px_0_#07070c]'
            }`}
        >
            <div className="flex justify-between items-center px-2.5 py-1.5 bg-[#141422] border-b-2 border-[#3a3d56] shrink-0">
                <h3 className="text-[0.75rem] m-0 text-[#e8eef5] font-bold uppercase tracking-widest flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 bg-[#33d6a6]" />
                    TERMINAL LOG
                </h3>
                <span className="text-[0.65rem] text-[#8b9bb4] uppercase">
                    {logs.length} ENTRIES
                </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
                {logs.length === 0 ? (
                    <div className="text-[0.7rem] text-[#5a607a] p-2 border-2 border-dashed border-[#232338]">
                        &gt; NO SIGNALS RECORDED.
                    </div>
                ) : (
                    <ul className="list-none m-0 p-0 flex flex-col gap-1">
                        {logs.map((log, index) => (
                            <li
                                key={index}
                                className={`px-2 py-1 text-[0.7rem] leading-snug break-words border-l-2 border-[#3a3d56] ${
                                    index % 2 === 0 ? 'bg-[#141422]' : 'bg-[#07070c]'
                                } ${getLogColor(log)}`}
                            >
                                <span className="text-[#5a607a] mr-1.5">&gt;</span>
                                {log}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
};
