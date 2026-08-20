"use client";

import { useState } from "react";

export function TodoList({ items }: { items: { text: string; done: boolean }[] }) {
  const [done, setDone] = useState(() => items.map((item) => item.done));

  return (
    <ul className="mt-3 space-y-2">
      {items.map((todo, index) => (
        <li
          key={`${todo.text}-${index}`}
          className="flex items-start gap-3 rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
        >
          <input
            type="checkbox"
            checked={done[index]}
            onChange={() =>
              setDone((prev) => prev.map((value, i) => (i === index ? !value : value)))
            }
            aria-label={todo.text}
            className="mt-[3px] h-4 w-4 shrink-0 rounded-[5px] border-[1.5px] border-stone-300"
          />
          <span
            className={`font-note text-[15px] leading-snug ${
              done[index] ? "text-stone-400 line-through" : "text-stone-800"
            }`}
          >
            {todo.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
