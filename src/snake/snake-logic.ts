export type Direction = "up" | "down" | "left" | "right";

export type Point = {
  x: number;
  y: number;
};

export type GridSize = {
  cols: number;
  rows: number;
};

export type SnakeState = {
  grid: GridSize;
  snake: Point[];
  direction: Direction;
  nextDirection: Direction;
  food: Point;
  score: number;
  alive: boolean;
};

export type SnakeOptions = {
  grid?: GridSize;
  initialLength?: number;
  rng?: () => number;
};

const DEFAULT_GRID: GridSize = { cols: 20, rows: 20 };

export function createInitialState(options: SnakeOptions = {}): SnakeState {
  const grid = options.grid ?? DEFAULT_GRID;
  const initialLength = Math.max(2, options.initialLength ?? 3);
  const head = {
    x: Math.floor(grid.cols / 2),
    y: Math.floor(grid.rows / 2),
  };
  const snake: Point[] = [head];
  for (let i = 1; i < initialLength; i += 1) {
    snake.push({ x: head.x - i, y: head.y });
  }

  const rng = options.rng ?? Math.random;
  const food = placeFood({ grid, snake }, rng);

  return {
    grid,
    snake,
    direction: "right",
    nextDirection: "right",
    food,
    score: 0,
    alive: true,
  };
}

export function queueDirection(state: SnakeState, requested: Direction): SnakeState {
  if (isOpposite(state.nextDirection, requested)) {
    return state;
  }
  if (state.nextDirection === requested) {
    return state;
  }
  return {
    ...state,
    nextDirection: requested,
  };
}

export function stepState(state: SnakeState, rng: () => number): SnakeState {
  if (!state.alive) {
    return state;
  }

  const direction = state.nextDirection;
  const head = state.snake[0];
  const nextHead = movePoint(head, direction);

  if (isOutOfBounds(nextHead, state.grid)) {
    return {
      ...state,
      direction,
      alive: false,
    };
  }

  const willGrow = pointsEqual(nextHead, state.food);
  const bodyToCheck = willGrow ? state.snake : state.snake.slice(0, -1);
  if (bodyToCheck.some(segment => pointsEqual(segment, nextHead))) {
    return {
      ...state,
      direction,
      alive: false,
    };
  }

  const nextSnake = willGrow ? [nextHead, ...state.snake] : [nextHead, ...state.snake.slice(0, -1)];

  const nextFood = willGrow ? placeFood({ grid: state.grid, snake: nextSnake }, rng) : state.food;
  const nextScore = willGrow ? state.score + 1 : state.score;

  return {
    ...state,
    snake: nextSnake,
    direction,
    nextDirection: direction,
    food: nextFood,
    score: nextScore,
  };
}

export function placeFood(state: { grid: GridSize; snake: Point[] }, rng: () => number): Point {
  const emptyCells: Point[] = [];
  for (let y = 0; y < state.grid.rows; y += 1) {
    for (let x = 0; x < state.grid.cols; x += 1) {
      if (!state.snake.some(segment => segment.x === x && segment.y === y)) {
        emptyCells.push({ x, y });
      }
    }
  }

  if (emptyCells.length === 0) {
    return { x: -1, y: -1 };
  }

  const index = Math.min(emptyCells.length - 1, Math.floor(rng() * emptyCells.length));
  return emptyCells[index];
}

export function movePoint(point: Point, direction: Direction): Point {
  switch (direction) {
    case "up":
      return { x: point.x, y: point.y - 1 };
    case "down":
      return { x: point.x, y: point.y + 1 };
    case "left":
      return { x: point.x - 1, y: point.y };
    case "right":
      return { x: point.x + 1, y: point.y };
  }
}

export function pointsEqual(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function isOutOfBounds(point: Point, grid: GridSize): boolean {
  return point.x < 0 || point.y < 0 || point.x >= grid.cols || point.y >= grid.rows;
}

export function isOpposite(a: Direction, b: Direction): boolean {
  return (
    (a === "up" && b === "down")
    || (a === "down" && b === "up")
    || (a === "left" && b === "right")
    || (a === "right" && b === "left")
  );
}
