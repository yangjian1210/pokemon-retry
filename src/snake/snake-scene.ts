import Phaser from "phaser";
import {
  createInitialState,
  type Direction,
  type GridSize,
  queueDirection,
  type SnakeState,
  stepState,
} from "./snake-logic";

const TICK_MS = 120;
const GRID_SIZE: GridSize = { cols: 20, rows: 20 };

const COLORS = {
  background: 0x2f2a38,
  grid: 0x4f465c,
  snake: 0x2fd57c,
  snakeHead: 0x48f59a,
  food: 0xf05c5c,
  text: "#f3f1f5",
  muted: "#c7c1d4",
};

export class SnakeScene extends Phaser.Scene {
  private state!: SnakeState;
  private graphics!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private gridOrigin = new Phaser.Math.Vector2();
  private cellSize = 24;
  private tickTimer?: Phaser.Time.TimerEvent;
  private paused = false;
  private touchControls: Phaser.GameObjects.Container | null = null;

  constructor() {
    super("SnakeScene");
  }

  create() {
    this.state = createInitialState({ grid: GRID_SIZE, rng: () => Phaser.Math.RND.frac() });
    this.graphics = this.add.graphics();

    this.scoreText = this.add.text(0, 0, "Score: 0", {
      fontFamily: "emerald",
      fontSize: "28px",
      color: COLORS.text,
    });

    this.statusText = this.add.text(0, 0, "", {
      fontFamily: "emerald",
      fontSize: "22px",
      color: COLORS.muted,
    });

    this.layout();
    this.scale.on("resize", () => this.layout());

    this.setupInput();
    this.setupTouchControls();
    this.startTicking();
    this.renderState();
  }

  private setupInput() {
    this.input.keyboard?.on("keydown", event => {
      const key = event.key.toLowerCase();
      const direction = this.getDirectionForKey(key);
      if (direction) {
        this.state = queueDirection(this.state, direction);
        return;
      }

      if (key === "r") {
        this.restart();
      }

      if (key === "p" || key === " ") {
        this.togglePause();
      }
    });
  }

  private setupTouchControls() {
    if (!this.sys.game.device.input.touch) {
      return;
    }

    const buttonSize = 60;
    const padding = 12;
    const centerX = this.scale.width * 0.5;
    const bottom = this.scale.height - 40;

    const controls = this.add.container(0, 0);

    const makeButton = (label: string, x: number, y: number, direction?: Direction, handler?: () => void) => {
      const button = this.add.rectangle(x, y, buttonSize, buttonSize, 0x3d3548, 0.85).setStrokeStyle(2, 0x6a6178);
      const text = this.add
        .text(x, y, label, {
          fontFamily: "emerald",
          fontSize: "20px",
          color: COLORS.text,
        })
        .setOrigin(0.5, 0.5);

      button.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
        if (direction) {
          this.state = queueDirection(this.state, direction);
        }
        handler?.();
      });

      controls.add([button, text]);
    };

    makeButton("U", centerX, bottom - buttonSize - padding, "up");
    makeButton("D", centerX, bottom + buttonSize + padding, "down");
    makeButton("L", centerX - buttonSize - padding, bottom, "left");
    makeButton("R", centerX + buttonSize + padding, bottom, "right");
    makeButton("Rst", this.scale.width - 80, 60, undefined, () => this.restart());
    makeButton("P", this.scale.width - 80, 130, undefined, () => this.togglePause());

    this.touchControls = controls;
  }

  private startTicking() {
    this.tickTimer?.remove(false);
    this.tickTimer = this.time.addEvent({
      delay: TICK_MS,
      loop: true,
      callback: () => this.tick(),
    });
  }

  private tick() {
    if (this.paused || !this.state.alive) {
      return;
    }

    this.state = stepState(this.state, () => Phaser.Math.RND.frac());
    this.renderState();
  }

  private renderState() {
    this.graphics.clear();

    const gridWidth = this.cellSize * this.state.grid.cols;
    const gridHeight = this.cellSize * this.state.grid.rows;

    this.graphics.fillStyle(COLORS.background, 1);
    this.graphics.fillRect(this.gridOrigin.x, this.gridOrigin.y, gridWidth, gridHeight);

    this.graphics.lineStyle(1, COLORS.grid, 0.45);
    for (let x = 0; x <= this.state.grid.cols; x += 1) {
      const px = this.gridOrigin.x + x * this.cellSize;
      this.graphics.lineBetween(px, this.gridOrigin.y, px, this.gridOrigin.y + gridHeight);
    }
    for (let y = 0; y <= this.state.grid.rows; y += 1) {
      const py = this.gridOrigin.y + y * this.cellSize;
      this.graphics.lineBetween(this.gridOrigin.x, py, this.gridOrigin.x + gridWidth, py);
    }

    this.drawCell(this.state.food, COLORS.food);

    this.state.snake.forEach((segment, index) => {
      this.drawCell(segment, index === 0 ? COLORS.snakeHead : COLORS.snake);
    });

    this.scoreText.setText(`Score: ${this.state.score}`);

    let status = "";
    if (!this.state.alive) {
      status = "Game Over · Press R to restart";
    } else if (this.paused) {
      status = "Paused · Press P to resume";
    }
    this.statusText.setText(status);
  }

  private drawCell(point: { x: number; y: number }, color: number) {
    if (point.x < 0 || point.y < 0) {
      return;
    }
    const inset = 2;
    const x = this.gridOrigin.x + point.x * this.cellSize + inset;
    const y = this.gridOrigin.y + point.y * this.cellSize + inset;
    const size = this.cellSize - inset * 2;

    this.graphics.fillStyle(color, 1);
    this.graphics.fillRect(x, y, size, size);
  }

  private getDirectionForKey(key: string): Direction | null {
    switch (key) {
      case "arrowup":
      case "w":
        return "up";
      case "arrowdown":
      case "s":
        return "down";
      case "arrowleft":
      case "a":
        return "left";
      case "arrowright":
      case "d":
        return "right";
      default:
        return null;
    }
  }

  private layout() {
    const padding = 40;
    const maxGridWidth = this.scale.width - padding * 2;
    const maxGridHeight = this.scale.height - padding * 4;
    const cellSize = Math.floor(Math.min(maxGridWidth / GRID_SIZE.cols, maxGridHeight / GRID_SIZE.rows));

    this.cellSize = Math.max(16, cellSize);
    const gridWidth = this.cellSize * GRID_SIZE.cols;
    const gridHeight = this.cellSize * GRID_SIZE.rows;

    this.gridOrigin.set((this.scale.width - gridWidth) / 2, (this.scale.height - gridHeight) / 2 + 20);

    this.scoreText.setPosition(this.gridOrigin.x, this.gridOrigin.y - 46);
    this.statusText.setPosition(this.gridOrigin.x, this.gridOrigin.y + gridHeight + 16);

    this.renderState();
  }

  private restart() {
    this.state = createInitialState({ grid: GRID_SIZE, rng: () => Phaser.Math.RND.frac() });
    this.paused = false;
    this.renderState();
  }

  private togglePause() {
    if (!this.state.alive) {
      return;
    }
    this.paused = !this.paused;
    this.renderState();
  }
}
