import React, { useEffect, useState } from 'react';
import type { GameNotification, NotificationType } from '../engine/types';

interface VisualNotificationsProps {
    notifications: readonly GameNotification[];
    currentTurn: number;
}

function getBorderColor(type: NotificationType): string {
    switch (type) {
        case 'RESEARCH_COMPLETE':
            return 'var(--color-primary)';
        case 'ATTACK':
            return 'var(--color-danger)';
        case 'VICTORY':
            return 'var(--color-secondary)';
        case 'DEFEAT':
            return '#666';
        case 'GENERIC':
            return '#fff';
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
        <div
            className="absolute top-5 left-1/2 -translate-x-1/2 pointer-events-none z-[100] flex flex-col gap-1.5 items-center w-[90%] max-w-[400px]"
        >
            {recent.map(note => {
                const color = getBorderColor(note.type);
                return (
                    <div
                        key={note.id}
                        className="w-full px-3 py-2 rounded-sm shadow-[0_2px_10px_rgba(0,0,0,0.5)] pointer-events-auto backdrop-blur-sm flex flex-col justify-center border border-[#333]"
                        style={{
                            background: 'rgba(0, 10, 20, 0.95)',
                            borderLeft: `3px solid ${color}`,
                            animation: 'slideDown 0.3s ease-out, fadeOut 0.5s ease-in 2.5s forwards',
                        }}
                    >
                        <h4
                            className="m-0 uppercase text-[0.8rem] tracking-wide font-bold"
                            style={{ color }}
                        >
                            {note.title}
                        </h4>
                        <p className="mt-0.5 mb-0 text-[0.75rem] text-[#ccc] leading-tight">{note.message}</p>
                    </div>
                );
            })}
        </div>
    );
};
