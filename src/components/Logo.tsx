import React from 'react';
import Svg, { Defs, LinearGradient, Line, Path, Rect, Stop, ClipPath, G } from 'react-native-svg';

/** ACRILIS mark: dark tile holding a lined sheet with a lifted corner. Same geometry as the app icon. */
export function Logo({ size = 64 }: { size?: number }) {
  const paper = 'M360 112 H912 V640 Q912 690 862 690 H470 Q360 690 360 580 Z';
  return (
    <Svg width={size} height={size} viewBox="112 112 800 800" accessibilityLabel="ACRILIS logo">
      <Defs>
        <LinearGradient id="t" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2B2B2E" /><Stop offset="1" stopColor="#121214" /></LinearGradient>
        <LinearGradient id="p" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F4F5F7" /><Stop offset="1" stopColor="#D9DBDF" /></LinearGradient>
        <LinearGradient id="c" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.6" stopColor="#E4E6EA" /><Stop offset="1" stopColor="#B9BCC2" /></LinearGradient>
        <ClipPath id="clip"><Rect x="112" y="112" width="800" height="800" rx="190" /></ClipPath>
        <ClipPath id="pc"><Path d={paper} /></ClipPath>
      </Defs>
      <Rect x="112" y="112" width="800" height="800" rx="190" fill="url(#t)" />
      <G clipPath="url(#clip)">
        <Path d="M300 112 H912 V700 Q912 760 852 760 H420 Q300 760 300 640 Z" fill="#3A3A3E" />
        <Path d={paper} fill="url(#p)" />
        <G clipPath="url(#pc)">
          {[0, 1, 2, 3, 4].map((i) => (
            <Line key={i} x1="430" y1={300 + i * 92} x2="880" y2={160 + i * 92} stroke="#C9CCD1" strokeWidth="10" strokeLinecap="round" />
          ))}
        </G>
        <Path d="M360 520 V690 H560 Q470 620 360 520 Z" fill="#3A3A3E" />
        <Path d="M360 520 Q520 480 560 690 Q480 590 360 520 Z" fill="url(#c)" />
      </G>
    </Svg>
  );
}
