// Apply one MSP_DISPLAYPORT payload (command 182) to a single-font display.
export class Display {
  constructor(columns = 30, rows = 16) {
    if (![columns, rows].every(n => Number.isInteger(n) && n >= 1 && n <= 255)) {
      throw new RangeError('Invalid grid size');
    }
    this.columns = columns;
    this.rows = rows;
    this.pending = new Uint16Array(columns * rows).fill(32);
    this.visible = this.pending.slice();
  }

  apply(bytes) {
    switch (bytes[0]) {
      case 1: // Release ownership immediately.
        this.pending.fill(32);
        this.visible.fill(32);
        return true;
      case 2:
        this.pending.fill(32);
        return false;
      case 3: {
        const [, row, column, attributes] = bytes;
        if (bytes.length < 5 || row >= this.rows || column >= this.columns) return false;
        const count = Math.min(bytes.length - 4, this.columns - column);
        for (let i = 0; i < count; i++) {
          const glyph = bytes[4 + i];
          if (glyph === 0) break;
          this.pending[row * this.columns + column + i] = glyph | ((attributes & 64) << 2);
        }
        return false;
      }
      case 4:
        this.visible.set(this.pending);
        return true;
      default:
        return false;
    }
  }
}
