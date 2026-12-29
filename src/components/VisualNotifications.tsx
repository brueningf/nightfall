import React, { useEffect, useState } from 'react';
import type { GameNotification, NotificationType } from '../engine/types';

interface VisualNotificationsProps {
    notifications: readonly GameNotification[];
    currentTurn: number;
}

function getBadgeStyle(type: NotificationType): { border: string; text: string; bg: string; tag: string } {
    switch (type) {
        case 'RESEARCH_COMPLETE':
            return { border: '#33d6a6', text: '#33d6a6', bg: '#141422', tag: 'TECH' };
        case 'ATTACK':
            return { border: '#e03c28', text: '#e03c28', bg: '#2c1428', tag: 'ALERT' };
        case 'VICTORY':
            return { border: '#ffd94a', text: '#ffd94a', bg: '#141422', tag: 'WIN' };
        case 'DEFEAT':
            return { border: '#8b9bb4', text: '#8b9bb4', bg: '#141422', tag: 'LOST' };
        case 'GENERIC':
            return { border: '#e8eef5', text: '#e8eef5', bg: '#141422', tag: 'INFO' };
    }
}

export const VisualNotifications: React.FC<VisualNotificationsProps> = ({ notifications, currentTurn }) => {
    const [dismissedTurn, setDismissedTurn] = useState<number | null>(null);

    const recent = notifications.filter(n => n.turn === currentTurn - 1);
    const shouldShow = recent.length > 0 && dismissedTurn !== currentTurn;

    useEffect(() => {
        if (recent.length === 0) return;

        const timer = window.setTimeout(() => {
            setDismissedTurn(currentTurn);
        }, 3000);
        return () => window.clearTimeout(timer);
    }, [currentTurn, recent.length]);

    if (!shouldShow) return null;

    return (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 pointer-events-none z-[100] flex flex-col gap-1.5 items-center w-[92%] max-w-[380px]">
            {recent.map(note => {
                const style = getBadgeStyle(note.type);
                return (
                    <div
                        key={note.id}
                        className="w-full px-2 py-1.5 rounded-none pointer-events-auto flex flex-col justify-center border-2 shadow-[2px_2px_0_#07070c]"
                        style={{
                            backgroundColor: style.bg,
                            borderColor: style.border,
                        }}
                    >
                        <div className="flex items-center gap-1.5">
                            <span
                                className="px-1 py-0 text-[0.55rem] font-mono font-bold uppercase tracking-wider text-[#07070c]"
                                style={{ backgroundColor: style.border }}
                            >
                                {style.tag}
                            </span>
                            <h4
                                className="m-0 uppercase text-[0.7rem] tracking-wider font-mono font-bold leading-none"
                                style={{ color: style.text }}
                            >
                                {note.title}
                            </h4>
                        </div>
                        <p className="mt-1 mb-0 text-[0.65rem] font-mono text-[#e8eef5] leading-tight">
                            {note.message}
                        </p>
                    </div>
                );
            })}
        </div>
    );
};
