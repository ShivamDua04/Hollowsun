import * as THREE from 'three';

/** The stone next to yours: mossed over, with room for a lily. */
export class SecondStone {
  readonly root = new THREE.Group();
  private lily = new THREE.Group();
  constructor() {
    const rock = new THREE.MeshLambertMaterial({ color: 0x5a5460 }), moss = new THREE.MeshLambertMaterial({ color: 0x39422f }), red = new THREE.MeshBasicMaterial({ color: 0xc4102a });
    const shape = new THREE.Shape([[-0.36, 0], [0.36, 0], [0.38, 0.8], [0.2, 1.05], [-0.12, 1.1], [-0.37, 0.86]].map(([x, y]) => new THREE.Vector2(x, y)));
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), rock), cover = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.05), moss), petal = new THREE.BoxGeometry(0.02, 0.22, 0.02);
    slab.castShadow = slab.receiveShadow = true;
    cover.position.set(0, 0.68, 0.21);
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(petal, red), a = (i / 8) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.08, 0.16, 0.42 + Math.sin(a) * 0.08);
      p.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      this.lily.add(p);
    }
    this.root.add(slab, cover, this.lily);
    this.root.rotation.set(-0.06, 0, 0.05);
  }
  set flower(on: boolean) { this.lily.visible = on; }
}
