import { useState } from 'react';
import { useUiStore, type TogetherSubRoute } from './store.js';
import type { Dictionary } from './i18n.js';

export function useFavorites(participantId: string, dict: Dictionary) {
  const en = useUiStore((state) => state.language) === 'en';
  const labels: Record<Exclude<TogetherSubRoute, 'hub'>, string> = {
    plans: en ? 'Free time & wishes' : 'Freie Zeit & Wünsche',
    touch: dict.together.liveTouch,
    draw: dict.together.drawing,
    highfive: dict.together.highFive,
    puzzle: dict.together.puzzle,
    question: dict.together.question,
    ritual: dict.together.ritual,
    dates: dict.together.dates,
    openwhen: dict.together.openWhen,
    capsules: dict.together.capsules,
    stars: dict.together.stars,
  };
  type Activity = keyof typeof labels;
  const key = 'lovesync.favorites.' + participantId;
  const [pins, setPins] = useState<Activity[]>(() => {
    try {
      return (localStorage.getItem(key) ?? '')
        .split(',')
        .filter((id): id is Activity => Object.hasOwn(labels, id))
        .slice(0, 2);
    } catch {
      return [];
    }
  });
  function pin(id: Activity) {
    const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id].slice(-2);
    try {
      localStorage.setItem(key, next.join(','));
    } catch {
      /* Session only */
    }
    setPins(next);
  }
  return { pins, pin, labels, en };
}
