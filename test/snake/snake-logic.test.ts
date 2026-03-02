import { describe, expect, it } from "vitest";
import { createInitialState, isOutOfBounds, placeFood, queueDirection, stepState } from "../../src/snake/snake-logic";

const makeRng = (values: number[]) => {
  let index = 0;
  return () => {
    const value = values[index] ?? 0;
    index += 1;
    return value;
  };
};

describe("snake-logic", () => {
  it("creates a valid initial state", () => {
    const state = createInitialState({ grid: { cols: 5, rows: 5 }, initialLength: 3, rng: makeRng([0]) });

    expect(state.snake).toHaveLength(3);
    expect(state.alive).toBe(true);
    expect(state.snake.some(segment => segment.x === state.food.x && segment.y === state.food.y)).toBe(false);
  });

  it("moves the snake forward", () => {
    const state = createInitialState({ grid: { cols: 6, rows: 6 }, initialLength: 3, rng: makeRng([0]) });
    const next = stepState(state, makeRng([0]));

    expect(next.snake[0]).toEqual({ x: state.snake[0].x + 1, y: state.snake[0].y });
    expect(next.snake).toHaveLength(3);
  });

  it("grows when eating food", () => {
    const state = createInitialState({ grid: { cols: 6, rows: 6 }, initialLength: 3, rng: makeRng([0]) });
    const food = { x: state.snake[0].x + 1, y: state.snake[0].y };
    const next = stepState({ ...state, food }, makeRng([0]));

    expect(next.snake).toHaveLength(4);
    expect(next.score).toBe(1);
  });

  it("detects wall collisions", () => {
    const state = createInitialState({ grid: { cols: 4, rows: 4 }, initialLength: 2, rng: makeRng([0]) });
    const atWall = {
      ...state,
      snake: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      direction: "left",
      nextDirection: "left",
    };
    const next = stepState(atWall, makeRng([0]));

    expect(next.alive).toBe(false);
    expect(isOutOfBounds({ x: -1, y: 0 }, atWall.grid)).toBe(true);
  });

  it("detects self collisions", () => {
    const state = createInitialState({ grid: { cols: 6, rows: 6 }, initialLength: 4, rng: makeRng([0]) });
    const looped = {
      ...state,
      snake: [
        { x: 2, y: 2 },
        { x: 2, y: 1 },
        { x: 1, y: 1 },
        { x: 1, y: 2 },
      ],
      direction: "up",
      nextDirection: "up",
      food: { x: 5, y: 5 },
    };

    const next = stepState(looped, makeRng([0]));
    expect(next.alive).toBe(false);
  });

  it("rejects opposite direction changes", () => {
    const state = createInitialState({ grid: { cols: 5, rows: 5 }, initialLength: 3, rng: makeRng([0]) });
    const next = queueDirection(state, "left");

    expect(next.nextDirection).toBe("right");
  });

  it("places food on an empty cell", () => {
    const grid = { cols: 3, rows: 3 };
    const snake = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
    ];

    const food = placeFood({ grid, snake }, makeRng([0]));
    expect(food).toEqual({ x: 2, y: 2 });
  });
});
