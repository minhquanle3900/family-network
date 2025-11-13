import React from 'react';

interface PieChartData {
    value: number;
    color: string;
    label: string;
}

interface SimplePieChartProps {
    data: PieChartData[];
    size?: number;
}

const SimplePieChart: React.FC<SimplePieChartProps> = ({ data, size = 120 }) => {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    if (total === 0) {
        return <div style={{ width: size, height: size }} className="rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">No Data</div>;
    }

    let cumulativePercentage = 0;

    const getCoordinatesForPercent = (percent: number) => {
        const x = Math.cos(2 * Math.PI * percent);
        const y = Math.sin(2 * Math.PI * percent);
        return [x, y];
    };

    return (
        <div className="flex flex-col items-center">
            <svg width={size} height={size} viewBox="-1 -1 2 2" style={{ transform: 'rotate(-90deg)' }}>
                {data.map((slice, index) => {
                    const [startX, startY] = getCoordinatesForPercent(cumulativePercentage);
                    const percentage = slice.value / total;
                    cumulativePercentage += percentage;
                    const [endX, endY] = getCoordinatesForPercent(cumulativePercentage);
                    const largeArcFlag = percentage > 0.5 ? 1 : 0;
                    
                    const pathData = [
                        `M ${startX} ${startY}`, // Move
                        `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`, // Arc
                        'L 0 0', // Line
                    ].join(' ');

                    return <path key={index} d={pathData} fill={slice.color} />;
                })}
            </svg>
             <div className="flex justify-center mt-3 text-xs space-x-3">
                {data.map((slice, index) => (
                    <div key={index} className="flex items-center">
                        <span className="w-2.5 h-2.5 rounded-full mr-1.5" style={{ backgroundColor: slice.color }}></span>
                        <span>{slice.label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default SimplePieChart;
