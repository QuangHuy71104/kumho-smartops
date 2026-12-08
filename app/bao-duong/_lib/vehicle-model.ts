import {
  BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { PartId, VehicleModelKind } from "./maintenance-parts";

const DIMENSIONS = {
  coach: { length: 10.7, width: 2.46, height: 3.34, wheel: 0.49, axles: [-3.35, 3.15] },
  minibus: { length: 7.1, width: 2.12, height: 2.72, wheel: 0.38, axles: [-2.08, 2.04] },
  truck: { length: 8.9, width: 2.36, height: 3.27, wheel: 0.49, axles: [-2.85, 2.3] },
} as const;

export function createVehicleModel(kind: VehicleModelKind) {
  const { length, width, height, wheel, axles } = DIMENSIONS[kind];
  const half = length / 2;
  const side = width / 2;
  const front = -half;
  const truck = kind === "truck";
  const minibus = kind === "minibus";
  const body = new Group();

  const paint = new MeshStandardMaterial({ color: "#e4e6e2", roughness: 0.32, metalness: 0.12 });
  const burgundy = new MeshStandardMaterial({ color: "#a12639", roughness: 0.35, metalness: 0.16 });
  const trim = new MeshStandardMaterial({ color: "#293241", roughness: 0.65 });
  const rubber = new MeshStandardMaterial({ color: "#141921", roughness: 0.91 });
  const rim = new MeshStandardMaterial({ color: "#a7b3c1", roughness: 0.28, metalness: 0.58 });
  const glass = new MeshStandardMaterial({ color: "#203a51", roughness: 0.19, metalness: 0.2 });
  const gloss = new MeshStandardMaterial({ color: "#6c94aa", roughness: 0.25, metalness: 0.24 });
  const lamp = new MeshStandardMaterial({ color: "#e1f3ff", emissive: "#77c0fa", emissiveIntensity: 0.55 });
  const tailLamp = new MeshStandardMaterial({ color: "#cf353a", emissive: "#b51923", emissiveIntensity: 0.5 });
  const reflector = new MeshStandardMaterial({ color: "#f7b255", emissive: "#dd750e", emissiveIntensity: 0.19 });

  function add(geometry: BufferGeometry, material: MeshStandardMaterial, x: number, y: number, z: number) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    body.add(mesh);
    return mesh;
  }

  function box(w: number, h: number, d: number, x: number, y: number, z: number, material: MeshStandardMaterial, radius = 0) {
    return add(radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new BoxGeometry(w, h, d), material, x, y, z);
  }

  box(length - 0.44, 0.39, width - 0.22, 0, 0.64, 0, trim, 0.1);

  if (truck) {
    box(2.12, 2.03, width - 0.14, front + 1.12, 1.68, 0, paint, 0.2);
    box(length - 2.52, 2.42, width, 1.16, 2.02, 0, paint, 0.09);
    box(length - 2.67, 0.23, width + 0.025, 1.16, 1.03, 0, burgundy, 0.055);
    box(0.052, 2.12, width - 0.19, half - 0.05, 1.99, 0, trim, 0.025);
    for (const end of [-1, 1]) {
      box(0.051, 2.06, (width - 0.3) / 2, half - 0.017, 1.99, end * side * 0.46, paint, 0.028);
      box(0.07, 1.95, 0.044, half + 0.006, 1.99, end * side * 0.44, rim);
    }
  } else {
    const bodyLength = minibus ? length - 0.55 : length - 0.10;
    box(bodyLength, height - 0.67, width, minibus ? 0.23 : 0, (height + 0.67) / 2, 0, paint, minibus ? 0.25 : 0.24);
    if (minibus) box(1.29, 0.96, width * 0.97, front + 0.68, 1.19, 0, paint, 0.20);
    box(length - 0.37, 0.42, width + 0.018, 0.02, 0.96, 0, burgundy, 0.10);
    box(length - 0.57, 0.13, width + 0.02, 0.04, 1.32, 0, burgundy, 0.06);
    box(length - 0.82, 0.06, width * 0.95, 0.03, height - 0.13, 0, trim, 0.026);
  }

  const glassHeight = minibus ? 0.68 : truck ? 0.67 : 0.91;
  const glassY = minibus ? 2.06 : truck ? 2.27 : 2.59;
  const faceX = front + (minibus ? 0.34 : truck ? -0.038 : -0.062);
  const glassTilt = minibus ? -0.35 : -0.13;
  const windscreenFrame = box(0.21, glassHeight + 0.14, width * 0.92, faceX + 0.10, glassY, 0, trim, 0.085);
  windscreenFrame.rotation.z = glassTilt;
  const windscreen = box(0.066, glassHeight, width * 0.86, faceX, glassY, 0, glass, 0.052);
  windscreen.rotation.z = glassTilt;
  const windscreenReflection = box(0.012, 0.025, width * 0.73,
    faceX - 0.053, glassY + glassHeight * 0.34, 0, gloss, 0.004);
  windscreenReflection.rotation.z = glassTilt;
  box(0.061, 0.043, width * 0.76, faceX - 0.065, glassY - glassHeight * 0.34, 0, trim, 0.018);
  box(0.079, 0.065, width * 0.68, front + 0.08, 1.08, 0, rim, 0.016);
  box(0.14, 0.21, width - 0.16, front + 0.2, 0.72, 0, trim, 0.05);
  box(0.13, 0.18, width - 0.12, half - 0.14, 0.72, 0, trim, 0.05);
  box(0.046, 0.11, 0.48, front + 0.07, 0.89, 0, paint, 0.015);

  for (const direction of [-1, 1]) {
    const edge = direction * side;
    const windowDepth = edge + direction * 0.016;
    const visualGlass = (size: number, x: number, z: number) => {
      box(size, glassHeight, 0.043, x, glassY, z, glass, 0.074);
      box(size * 0.87, 0.032, 0.014, x, glassY + glassHeight * 0.37, z + direction * 0.023, gloss, 0.004);
    };
    if (truck) {
      visualGlass(1.32, front + 1.1, direction * (side - 0.052));
      for (let rib = 0; rib < 10; rib++) {
        box(0.025, 1.87, 0.026, front + 2.8 + rib * 0.55, 2.16, windowDepth, rim, 0.01);
      }
    } else {
      const columns = minibus ? 4 : 7;
      const startX = front + (minibus ? 1.3 : 0.83);
      const span = half - 0.5 - startX;
      for (let i = 0; i < columns; i++) {
        visualGlass(span / columns - 0.105, startX + (i + 0.5) * span / columns, windowDepth);
      }
      for (let i = 0; i < (minibus ? 2 : 3); i++) {
        const x = (minibus ? -1.24 : -2.08) + i * 1.51;
        box(0.024, 0.59, 0.019, x, 1.23, windowDepth, trim);
        box(0.22, 0.035, 0.034, x + 0.23, 1.48, windowDepth, rim, 0.013);
      }
    }
    box(0.15, 0.066, 0.33, front + 0.72, glassY - 0.23, edge + direction * 0.12, trim, 0.027);
    box(0.22, 0.20, 0.14, front + 0.72, glassY - 0.14, edge + direction * 0.32, trim, 0.04);
    box(0.103, 0.19, 0.46, front + 0.077, truck ? 1.19 : 1.02, edge * 0.68, lamp, 0.047);
    box(0.103, 0.29, 0.23, half - 0.022, 1.04, edge * 0.83, tailLamp, 0.04);
    box(0.18, 0.067, 0.027, half * 0.56, 1.01, windowDepth, reflector, 0.013);

    for (const axle of axles) {
      const tyreWidth = truck ? 0.32 : 0.24;
      const center = edge + direction * 0.012;
      const outer = center + direction * (tyreWidth / 2 + 0.013);
      const cylinder = (radius: number, depth: number, z: number, material: MeshStandardMaterial, sides: number) => {
        const mesh = add(new CylinderGeometry(radius, radius, depth, sides), material, axle, wheel, z);
        mesh.rotation.x = Math.PI / 2;
      };
      cylinder(wheel, tyreWidth, center, rubber, 40);
      cylinder(wheel * 0.70, 0.032, outer, rim, 32);
      cylinder(wheel * 0.48, 0.038, outer + direction * 0.011, trim, 24);
      cylinder(wheel * 0.28, 0.039, outer + direction * 0.035, rim, 20);
      for (let lug = 0; lug < 6; lug++) {
        const angle = MathUtils.degToRad(lug * 60);
        const nut = add(new CylinderGeometry(0.032, 0.032, 0.026, 8), rim,
          axle + Math.cos(angle) * wheel * 0.38, wheel + Math.sin(angle) * wheel * 0.38, outer + direction * 0.03);
        nut.rotation.x = Math.PI / 2;
      }
    }
  }

  const climateX = truck ? front + 1.21 : 0.4;
  const climateY = truck ? 2.72 : height;
  box(truck ? 0.8 : 1.76, 0.17, width * 0.70, climateX, climateY + 0.05, 0, paint, 0.084);
  for (let grille = 0; grille < 6; grille++) {
    box(0.028, 0.015, width * 0.37, climateX - 0.26 + grille * 0.104, climateY + 0.139, 0, trim);
  }

  const anchors: Record<PartId, Vector3> = {
    engine: new Vector3(kind === "coach" ? half - 0.32 : front + 0.51, 1.34, side * 0.76),
    brakes: new Vector3(axles[0], wheel, side + 0.22),
    tires: new Vector3(axles[1], wheel, side + 0.22),
    electrical: new Vector3(front - 0.08, truck ? 1.27 : 1.02, side * 0.53),
    transmission: new Vector3(0, 0.59, side + 0.20),
    climate: new Vector3(climateX, climateY + 0.24, 0),
    body: new Vector3(1.27, truck ? 2.25 : 1.64, side + 0.04),
  };

  return { body, anchors, length, height };
}
