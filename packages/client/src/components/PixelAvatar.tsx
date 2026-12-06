import React, { useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import * as pixelArt from '@dicebear/pixel-art';

export function PixelAvatar({ seed, className, transparent = false }: { seed: string; className?: string; transparent?: boolean }) {
  const image = useMemo(() => createAvatar(pixelArt, {
    seed,
    backgroundColor: transparent ? ['transparent'] : ['d9e8fa', 'f4debf', 'd7eadc', 'e9def4', 'f6dfe3'],
  }).toDataUri(), [seed, transparent]);
  return <img src={image} alt="" className={className} draggable={false}/>;
}
