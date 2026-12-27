// A read-only instrument. Progress is cumulative across the start line, and
// positive offset points to the driver's right even through a hairpin.
(() => {
  'use strict';
  class RearRadar {
    constructor(node, T) {
      this.node = node;
      this.arrow = node.querySelector('.rearPointer');
      this.value = node.querySelector('b');
      this.labels = [
        T('左后方，{gap} 米', 'Behind on the left, {gap} m'),
        T('正后方，{gap} 米', 'Directly behind, {gap} m'),
        T('右后方，{gap} 米', 'Behind on the right, {gap} m')
      ];
      this.hide();
    }
    hide() {
      if (!this.node.hidden) this.node.hidden = true;
      this.last = null;
    }
    update(now, car, rival) {
      if (!rival || car.finish != null || rival.finish != null ||
          car.phased > 0 || rival.phased > 0) return this.hide();
      const gap = car.progress - rival.progress;
      const side = rival.offset - car.offset;
      if (!(gap > 0) || !Number.isFinite(gap) || !Number.isFinite(side)) return this.hide();

      // A tiny lead must be established once. Drop immediately on a pass.
      const fresh = this.last === null || now - this.last > 250 || now < this.last;
      if (fresh && gap < .35) return this.hide();
      const dt = now - this.last;
      this.last = now;
      if (fresh) {
        this.x = side;
        this.metres = Math.round(gap);
        this.direction = 0;
        this.tone = 'far';
        this.position = this.caption = null;
        this.node.hidden = false;
      } else {
        // Time-based filtering works at both the touch HUD and desktop rates.
        this.x += (side - this.x) * (1 - Math.exp(-dt / 65));
        if (Math.abs(gap - this.metres) > .6) this.metres = Math.round(gap);
      }
      const lateral = Math.abs(this.x);
      const direction = lateral > (this.direction ? .55 : .85) ? Math.sign(this.x) : 0;
      this.direction = direction;
      const tone = gap <= (this.tone === 'near' ? 12 : 10) ? 'near' :
        gap <= (this.tone === 'far' ? 30 : 33) ? 'closing' : 'far';
      if (this.node.dataset.range !== tone) this.node.dataset.range = tone;
      this.tone = tone;
      const metres = this.metres || '<1';
      if (this.caption !== metres || this.labelSide !== direction) {
        if (this.caption !== metres) this.value.textContent = metres;
        this.node.setAttribute('aria-label', this.labels[direction + 1].replace('{gap}', metres));
        this.caption = metres;
        this.labelSide = direction;
      }
      // Keep a quiet centre and leave enough travel to see a change of line.
      const position = Math.round(Math.sign(this.x) * Math.min(1, Math.max(0, lateral - .45) / 3.5) * 100);
      if (this.position !== position) {
        const angle = Math.max(-62, Math.min(62, position * 1.55));
        this.arrow.style.transform = 'translateX(' + position * .39 + '%) rotate(' + (-angle) + 'deg)';
        this.position = position;
      }
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = RearRadar;
  else window.KartRearRadar = RearRadar;
})();
