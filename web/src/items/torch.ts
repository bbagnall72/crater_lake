import type { Item } from '../engine/items';
import { WOOD } from '../engine/physics';

/**
 * A stick with a rag on it. It gets the tag `fire` once it has touched something burning: any prop with
 * the tag `fire`. Things that can burn are tool spots with `tool: 'fire'`.
 */
export default {
  name: 'Torch',
  make(area) {
    const torch = area.prop({ tag: 'torch', cylinder: [0.018, 0.5], at: [0, 0, 0], color: 0x8a5a2b, material: WOOD });
    const rag = area.decor({ parent: torch.mesh, cylinder: [0.035, 0.1], at: [0, 0.24, 0], color: 0xcabd9c });
    const flame = area.decor({ parent: torch.mesh, ball: 0.06, at: [0, 0.33, 0], color: 0xffa030, glow: 1 });
    flame.visible = false;
    area.onUpdate(() => {
      if (flame.visible) {
        flame.scale.set(1, 1.4 + Math.sin(area.time * 17) * 0.25, 1);
        return;
      }
      const near = area.physics.props.some((p) => p !== torch && p.tag === 'fire' && p.mesh.position.distanceTo(rag.getWorldPosition(p.mesh.position.clone())) < 0.3);
      if (torch.held && near) {
        flame.visible = true;
        torch.tag = 'fire';
        area.sound.play('splash', torch.mesh);
      }
    });
    return torch;
  },
} satisfies Item;
