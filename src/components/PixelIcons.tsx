import React from 'react';

export type PixelIconName =
    | 'bastion'
    | 'wheat'
    | 'wood'
    | 'shard'
    | 'pop'
    | 'crew'
    | 'miner'
    | 'shield'
    | 'fortify'
    | 'swords'
    | 'tech'
    | 'scan'
    | 'log'
    | 'gate'
    | 'exit'
    | 'skull'
    | 'sun'
    | 'wall'
    | 'armor'
    | 'rifle'
    | 'book'
    | 'cloud'
    | 'obsidian'
    | 'play'
    | 'sound'
    | 'music';

interface PixelIconProps {
    name: PixelIconName;
    size?: number;
    className?: string;
    color?: string;
}

/**
 * Hand-crafted 12x12 crisp pixel-art SVG icons aligned with the
 * 16-color NightFall palette.
 */
export const PixelIcon: React.FC<PixelIconProps> = ({
    name,
    size = 16,
    className = '',
    color = 'currentColor',
}) => {
    const renderGlyph = () => {
        switch (name) {
            case 'bastion':
                return (
                    <>
                        <rect x="1" y="1" width="2" height="3" fill={color} />
                        <rect x="5" y="1" width="2" height="3" fill={color} />
                        <rect x="9" y="1" width="2" height="3" fill={color} />
                        <rect x="1" y="4" width="10" height="7" fill={color} />
                        <rect x="2" y="5" width="2" height="2" fill="#ffd94a" />
                        <rect x="8" y="5" width="2" height="2" fill="#ffd94a" />
                        <rect x="4" y="7" width="4" height="4" fill="#07070c" />
                        <rect x="5" y="7" width="2" height="1" fill="#3a3d56" />
                    </>
                );
            case 'wheat':
                return (
                    <>
                        <rect x="5" y="1" width="2" height="2" fill={color} />
                        <rect x="3" y="2" width="2" height="2" fill={color} />
                        <rect x="7" y="2" width="2" height="2" fill={color} />
                        <rect x="5" y="3" width="2" height="7" fill={color} />
                        <rect x="2" y="5" width="3" height="2" fill={color} />
                        <rect x="7" y="5" width="3" height="2" fill={color} />
                        <rect x="3" y="8" width="2" height="1" fill="#1e6b4f" />
                        <rect x="7" y="8" width="2" height="1" fill="#1e6b4f" />
                        <rect x="4" y="10" width="4" height="1" fill="#1e6b4f" />
                    </>
                );
            case 'wood':
                return (
                    <>
                        <rect x="2" y="2" width="8" height="3" fill={color} />
                        <rect x="1" y="5" width="10" height="3" fill={color} />
                        <rect x="2" y="8" width="8" height="2" fill="#7a131c" />
                        <rect x="8" y="2" width="2" height="3" fill="#ffd94a" />
                        <rect x="9" y="5" width="2" height="3" fill="#ffd94a" />
                        <rect x="3" y="3" width="4" height="1" fill="#ffd94a" />
                    </>
                );
            case 'shard':
                return (
                    <>
                        <rect x="5" y="0" width="2" height="2" fill="#e8eef5" />
                        <rect x="4" y="2" width="4" height="2" fill="#e8eef5" />
                        <rect x="3" y="4" width="6" height="3" fill={color} />
                        <rect x="2" y="5" width="8" height="2" fill={color} />
                        <rect x="3" y="7" width="6" height="2" fill="#7a1c4b" />
                        <rect x="4" y="9" width="4" height="2" fill="#7a1c4b" />
                        <rect x="5" y="11" width="2" height="1" fill="#2c1428" />
                        <rect x="4" y="4" width="1" height="3" fill="#e8eef5" />
                    </>
                );
            case 'pop':
            case 'crew':
                return (
                    <>
                        <rect x="4" y="1" width="4" height="4" fill={color} />
                        <rect x="5" y="2" width="2" height="1" fill="#3a3d56" />
                        <rect x="3" y="5" width="6" height="3" fill={color} />
                        <rect x="2" y="6" width="1" height="3" fill={color} />
                        <rect x="9" y="6" width="1" height="3" fill={color} />
                        <rect x="3" y="8" width="2" height="3" fill={color} />
                        <rect x="7" y="8" width="2" height="3" fill={color} />
                    </>
                );
            case 'miner':
                return (
                    <>
                        <rect x="2" y="1" width="7" height="2" fill={color} />
                        <rect x="1" y="3" width="2" height="2" fill="#8b9bb4" />
                        <rect x="8" y="2" width="3" height="2" fill={color} />
                        <rect x="9" y="4" width="2" height="1" fill="#ffd94a" />
                        <rect x="5" y="3" width="2" height="8" fill="#f48c25" />
                    </>
                );
            case 'shield':
                return (
                    <>
                        <rect x="2" y="1" width="8" height="2" fill={color} />
                        <rect x="1" y="3" width="10" height="4" fill={color} />
                        <rect x="2" y="7" width="8" height="2" fill={color} />
                        <rect x="4" y="9" width="4" height="1" fill={color} />
                        <rect x="5" y="10" width="2" height="1" fill={color} />
                        <rect x="5" y="3" width="2" height="5" fill="#e8eef5" />
                    </>
                );
            case 'fortify':
                return (
                    <>
                        <rect x="1" y="0" width="3" height="3" fill={color} />
                        <rect x="8" y="0" width="3" height="3" fill={color} />
                        <rect x="1" y="3" width="10" height="3" fill={color} />
                        <rect x="3" y="6" width="6" height="5" fill={color} />
                        <rect x="5" y="8" width="2" height="3" fill="#07070c" />
                        <rect x="4" y="4" width="4" height="1" fill="#232338" />
                    </>
                );
            case 'swords':
                return (
                    <>
                        <rect x="1" y="1" width="2" height="2" fill={color} />
                        <rect x="3" y="3" width="2" height="2" fill={color} />
                        <rect x="5" y="5" width="2" height="2" fill="#e8eef5" />
                        <rect x="9" y="1" width="2" height="2" fill={color} />
                        <rect x="7" y="3" width="2" height="2" fill={color} />
                        <rect x="3" y="7" width="2" height="2" fill={color} />
                        <rect x="1" y="9" width="2" height="2" fill="#f48c25" />
                        <rect x="7" y="7" width="2" height="2" fill={color} />
                        <rect x="9" y="9" width="2" height="2" fill="#f48c25" />
                    </>
                );
            case 'tech':
                return (
                    <>
                        <rect x="4" y="1" width="4" height="2" fill="#e8eef5" />
                        <rect x="4" y="3" width="4" height="2" fill="#8b9bb4" />
                        <rect x="3" y="5" width="6" height="2" fill={color} />
                        <rect x="2" y="7" width="8" height="3" fill={color} />
                        <rect x="3" y="10" width="6" height="1" fill="#1e6b4f" />
                        <rect x="4" y="7" width="2" height="2" fill="#e8eef5" />
                    </>
                );
            case 'scan':
                return (
                    <>
                        <rect x="3" y="0" width="6" height="2" fill={color} />
                        <rect x="1" y="2" width="2" height="8" fill={color} />
                        <rect x="9" y="2" width="2" height="8" fill={color} />
                        <rect x="3" y="10" width="6" height="2" fill={color} />
                        <rect x="4" y="4" width="4" height="4" fill="#07070c" />
                        <rect x="5" y="5" width="2" height="2" fill="#ffd94a" />
                        <rect x="6" y="3" width="2" height="2" fill={color} />
                    </>
                );
            case 'log':
            case 'book':
                return (
                    <>
                        <rect x="2" y="1" width="8" height="10" fill={color} />
                        <rect x="3" y="2" width="6" height="2" fill="#07070c" />
                        <rect x="3" y="5" width="6" height="1" fill="#07070c" />
                        <rect x="3" y="7" width="4" height="1" fill="#07070c" />
                        <rect x="3" y="9" width="6" height="1" fill="#3a3d56" />
                    </>
                );
            case 'gate':
                return (
                    <>
                        <rect x="3" y="0" width="6" height="2" fill={color} />
                        <rect x="1" y="2" width="2" height="9" fill={color} />
                        <rect x="9" y="2" width="2" height="9" fill={color} />
                        <rect x="3" y="2" width="6" height="9" fill="#7a1c4b" />
                        <rect x="4" y="4" width="4" height="5" fill="#07070c" />
                        <rect x="5" y="5" width="2" height="3" fill="#ffd94a" />
                    </>
                );
            case 'exit':
                return (
                    <>
                        <rect x="1" y="1" width="6" height="10" fill={color} />
                        <rect x="3" y="3" width="3" height="6" fill="#07070c" />
                        <rect x="7" y="5" width="3" height="2" fill="#ffd94a" />
                        <rect x="9" y="4" width="2" height="4" fill="#ffd94a" />
                    </>
                );
            case 'skull':
                return (
                    <>
                        <rect x="3" y="1" width="6" height="2" fill={color} />
                        <rect x="2" y="3" width="8" height="4" fill={color} />
                        <rect x="3" y="4" width="2" height="2" fill="#07070c" />
                        <rect x="7" y="4" width="2" height="2" fill="#07070c" />
                        <rect x="3" y="7" width="6" height="3" fill={color} />
                        <rect x="4" y="8" width="1" height="2" fill="#07070c" />
                        <rect x="7" y="8" width="1" height="2" fill="#07070c" />
                    </>
                );
            case 'sun':
                return (
                    <>
                        <rect x="5" y="0" width="2" height="2" fill={color} />
                        <rect x="5" y="10" width="2" height="2" fill={color} />
                        <rect x="0" y="5" width="2" height="2" fill={color} />
                        <rect x="10" y="5" width="2" height="2" fill={color} />
                        <rect x="3" y="3" width="6" height="6" fill={color} />
                        <rect x="4" y="4" width="4" height="4" fill="#e8eef5" />
                    </>
                );
            case 'wall':
            case 'obsidian':
                return (
                    <>
                        <rect x="1" y="1" width="10" height="10" fill={color} />
                        <rect x="1" y="4" width="10" height="1" fill="#07070c" />
                        <rect x="1" y="8" width="10" height="1" fill="#07070c" />
                        <rect x="5" y="1" width="1" height="3" fill="#07070c" />
                        <rect x="8" y="5" width="1" height="3" fill="#07070c" />
                        <rect x="4" y="9" width="1" height="2" fill="#07070c" />
                    </>
                );
            case 'armor':
                return (
                    <>
                        <rect x="1" y="1" width="3" height="3" fill={color} />
                        <rect x="8" y="1" width="3" height="3" fill={color} />
                        <rect x="3" y="2" width="6" height="8" fill={color} />
                        <rect x="4" y="4" width="4" height="3" fill="#07070c" />
                        <rect x="5" y="5" width="2" height="1" fill="#ffd94a" />
                    </>
                );
            case 'rifle':
                return (
                    <>
                        <rect x="0" y="4" width="11" height="3" fill={color} />
                        <rect x="9" y="4" width="3" height="2" fill="#ffd94a" />
                        <rect x="2" y="7" width="3" height="3" fill="#5a607a" />
                        <rect x="6" y="3" width="2" height="1" fill="#33d6a6" />
                    </>
                );
            case 'cloud':
                return (
                    <>
                        <rect x="3" y="2" width="6" height="2" fill={color} />
                        <rect x="1" y="4" width="10" height="3" fill={color} />
                        <rect x="3" y="9" width="2" height="2" fill="#33d6a6" />
                        <rect x="7" y="8" width="2" height="2" fill="#33d6a6" />
                    </>
                );
            case 'play':
                return (
                    <>
                        <rect x="3" y="1" width="2" height="10" fill={color} />
                        <rect x="5" y="2" width="2" height="8" fill={color} />
                        <rect x="7" y="4" width="2" height="4" fill={color} />
                        <rect x="9" y="5" width="1" height="2" fill={color} />
                    </>
                );
            case 'sound':
                return (
                    <>
                        <rect x="1" y="4" width="3" height="4" fill={color} />
                        <rect x="4" y="2" width="2" height="8" fill={color} />
                        <rect x="7" y="3" width="1" height="6" fill={color} />
                        <rect x="9" y="1" width="2" height="10" fill={color} />
                    </>
                );
            case 'music':
                return (
                    <>
                        <rect x="3" y="1" width="7" height="2" fill={color} />
                        <rect x="3" y="3" width="2" height="5" fill={color} />
                        <rect x="8" y="3" width="2" height="5" fill={color} />
                        <rect x="1" y="7" width="4" height="3" fill={color} />
                        <rect x="6" y="7" width="4" height="3" fill={color} />
                    </>
                );
        }
    };

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 12 12"
            shapeRendering="crispEdges"
            className={`inline-block shrink-0 ${className}`}
            aria-hidden="true"
        >
            {renderGlyph()}
        </svg>
    );
};
