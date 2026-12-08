"use client";

import { useEffect, useRef, useState } from "react";
import {
  ACESFilmicToneMapping, CircleGeometry, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshBasicMaterial,
  OrthographicCamera, Scene, Vector3, WebGLRenderer, type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PART_LEVELS, type MaintenancePart, type PartId, type VehicleModelKind } from "../_lib/maintenance-parts";
import { createVehicleModel } from "../_lib/vehicle-model";
import styles from "./VehicleInspector.module.css";

type ViewCommands = {
  draw: () => void;
  setAngle: (side: boolean) => void;
  zoom: (factor: number) => void;
};

export default function Vehicle3D({ kind, parts, activePart, onSelect }: {
  kind: VehicleModelKind;
  parts: MaintenancePart[];
  activePart: PartId;
  onSelect: (id: PartId) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<Partial<Record<PartId, HTMLButtonElement>>>({});
  const commands = useRef<ViewCommands | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    let dispose: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      const stage = stageRef.current;
      if (!stage) return;
      let renderer: WebGLRenderer;
      try {
        renderer = new WebGLRenderer({ alpha: true, antialias: true });
      } catch {
        setState("unavailable");
        return;
      }

      const scene = new Scene();
      const model = createVehicleModel(kind);
      scene.add(model.body);
      scene.add(new HemisphereLight("#e5f2fd", "#293241", 2.1));
      const key = new DirectionalLight("#ffeddc", 3.5);
      key.position.set(-4, 7, 5);
      scene.add(key);
      const rim = new DirectionalLight("#98c8fa", 2.15);
      rim.position.set(4, 5, -6);
      scene.add(rim);

      const grid = new GridHelper(38, 38, "#455f73", "#33485a");
      grid.material.transparent = true;
      grid.material.opacity = 0.40;
      scene.add(grid);
      const shadow = new Mesh(new CircleGeometry(1, 48), new MeshBasicMaterial({ color: "#0b151f", transparent: true, opacity: 0.5, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.014;
      shadow.scale.set(model.length * 0.53, 1.68, 1);
      scene.add(shadow);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.domElement.className = styles.canvas;
      renderer.domElement.setAttribute("aria-hidden", "true");
      stage.prepend(renderer.domElement);

      const camera = new OrthographicCamera(-6, 6, 3.5, -3.5, 0.1, 100);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, model.height * 0.45, 0);
      controls.enablePan = false;
      controls.minPolarAngle = Math.PI / 4.5;
      controls.maxPolarAngle = Math.PI / 2 - 0.055;
      controls.minZoom = 0.75;
      controls.maxZoom = 1.85;
      const point = new Vector3();

      function draw() {
        renderer.render(scene, camera);
        for (const id of Object.keys(markerRefs.current) as PartId[]) {
          const marker = markerRefs.current[id];
          if (!marker) continue;
          point.copy(model.anchors[id]).project(camera);
          const visible = Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1;
          marker.style.visibility = visible ? "visible" : "hidden";
          marker.style.left = `${Math.min(96, Math.max(4, (point.x + 1) * 50))}%`;
          marker.style.top = `${Math.min(94, Math.max(6, (1 - point.y) * 50))}%`;
        }
      }

      function setAngle(side: boolean) {
        camera.position.set(side ? 0 : -8, side ? 3.9 : 5.7, side ? 13 : 11);
        camera.zoom = 1;
        camera.updateProjectionMatrix();
        controls.update();
        draw();
      }

      function resize() {
        if (!stage) return;
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        if (!width || !height) return;
        const aspect = width / height;
        const halfHeight = Math.max(model.height * 0.84, model.length * 0.55 / aspect);
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        draw();
      }

      function contextLost(event: Event) {
        event.preventDefault();
        setState("unavailable");
      }

      commands.current = {
        draw,
        setAngle,
        zoom(factor) {
          camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * factor));
          camera.updateProjectionMatrix();
          draw();
        },
      };
      setAngle(false);
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(stage);
      controls.addEventListener("change", draw);
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      setState("ready");

      dispose = () => {
        observer.disconnect();
        controls.removeEventListener("change", draw);
        controls.dispose();
        renderer.domElement.removeEventListener("webglcontextlost", contextLost);
        const materials = new Set<Material>();
        scene.traverse((object) => {
          if ("geometry" in object) (object as Mesh).geometry.dispose();
          if ("material" in object) {
            const material = (object as Mesh).material;
            for (const entry of Array.isArray(material) ? material : [material]) materials.add(entry);
          }
        });
        materials.forEach((material) => material.dispose());
        renderer.dispose();
        renderer.domElement.remove();
        renderer.forceContextLoss();
        commands.current = null;
      };
    });

    return () => {
      cancelAnimationFrame(frame);
      dispose?.();
    };
  }, [kind]);

  useEffect(() => {
    if (state === "ready") commands.current?.draw();
  }, [activePart, parts, state]);

  const visibleParts = parts.filter((part) => part.level !== "unknown" || part.id === activePart);
  return <div className={styles.viewer}>
    <div className={styles.stage} ref={stageRef} role="group" aria-label="Mô hình 3D phương tiện">
      {state === "ready" ? visibleParts.map((part) => <button
        type="button"
        key={part.id}
        ref={(element) => {
          if (element) markerRefs.current[part.id] = element;
          else delete markerRefs.current[part.id];
        }}
        className={styles.marker}
        data-level={part.level}
        aria-label={`Trên mô hình: ${part.label}, ${PART_LEVELS[part.level].label}`}
        aria-pressed={part.id === activePart}
        onClick={() => onSelect(part.id)}
      >
        <i aria-hidden="true" />
        <span>{part.label}</span>
      </button>) : <p className={styles.viewMessage} role="status">
        {state === "unavailable" ? "Thiết bị không hiển thị được mô hình 3D. Xem trạng thái trong danh sách bộ phận."
          : "Đang dựng mô hình 3D…"}
      </p>}
    </div>
    {state === "ready" ? <div className={styles.controls} role="group" aria-label="Điều khiển mô hình">
      <span>Kéo để xoay</span>
      <button type="button" onClick={() => commands.current?.setAngle(false)}>Góc chuẩn</button>
      <button type="button" onClick={() => commands.current?.setAngle(true)}>Nhìn ngang</button>
      <div className={styles.zoom}>
        <button type="button" aria-label="Thu nhỏ mô hình" onClick={() => commands.current?.zoom(1 / 1.18)}>−</button>
        <button type="button" aria-label="Phóng to mô hình" onClick={() => commands.current?.zoom(1.18)}>+</button>
      </div>
    </div> : null}
  </div>;
}
