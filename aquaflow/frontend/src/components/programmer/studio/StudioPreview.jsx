import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { EasyScene } from '../../panels/designer/easy/EasyScene';
import { basinPolygon, sitePool, sceneItems, showJets } from '../../panels/designer/easy/sceneData';
import { createShowHistory } from '../../preview/studio/showHistory';
import { previewPlanProject } from '../../../show/fullShowPreview';
import { createFullShowPreview } from '../../../show/fullShowPreview';
import { createICANPreviewPlan } from '../../../hardware/icanPatternPreview';
import useEngineeringStore from '../../../store/engineeringStore';
import useProjectStore from '../../../store/projectStore';
import { poolCenter } from '../../../engineering/geometryContract';
import { normalizeCameraTrack } from '../../preview/camera/cameraTrack';

export default function StudioPreview({ clips, time, selected, onSelect, frame }) {
  const wrapper = useRef(null), overlay = useRef(null), sceneRef = useRef(null);
  const [freeLook, setFreeLook] = useState(false);
  const fixtures = useEngineeringStore(s => s.fixtures);
  const geometry = useEngineeringStore(s => s.geometry), params = useEngineeringStore(s => s.params), poolType = useEngineeringStore(s => s.poolType);
  const blankSite = useEngineeringStore(s => s.blankSite);   // blank site: no stand-in pool (sceneData.sitePool)
  const render = useProjectStore(s => s.render || {});
  const track = useMemo(() => normalizeCameraTrack(render.cameraTrack), [render.cameraTrack]);
  const viewThrough = render.cameraMode === 'animated' && track.keys.length > 0;
  const center = useMemo(() => poolCenter(geometry, params, poolType), [geometry, params, poolType]);
  const pool = useMemo(() => sitePool(geometry, params, poolType, center, blankSite), [geometry, params, poolType, center, blankSite]);
  const current = useRef({ selected, onSelect, time });
  current.current = { selected, onSelect, time };
  const hitPoints = useRef([]), start = useRef(null);

  const preview = useMemo(() => {
    try {
      if (!clips.length) return { history: createShowHistory({ fixtures, clips: [] }), nonvisual: 0, error: '' };
      const full = createFullShowPreview(clips, fixtures, 'Show Programming Studio preview', { skipUnsupported: true });
      const project = previewPlanProject(createICANPreviewPlan(full, 1), fixtures);
      return { history: createShowHistory(project), nonvisual: full.skippedClips || 0, error: '' };
    } catch (error) {
      return { history: createShowHistory({ fixtures, clips: [] }), nonvisual: 0, error: error.message };
    }
  }, [clips, fixtures]);

  useEffect(() => {
    const scene = new EasyScene(wrapper.current, {}, { maxParticles: 240000 });
    scene.setRealistic(true);
    sceneRef.current = scene;
    return () => { scene.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setData({ items: sceneItems(fixtures, center), links: [], jets: showJets(fixtures), effects: [], pool,
      safetyBasin: basinPolygon(pool), haze: Number(render.laserHaze ?? 0.35), poolReflection: Number(render.poolReflection ?? 1),
      selectedId: null, selectedLinkId: null, showLinks: false, showLabels: false });
    scene.setShowSource(preview.history);
  }, [fixtures, center, pool, preview.history, render.laserHaze, render.poolReflection]);

  useEffect(() => { sceneRef.current?.setMist(render.studioMist === true); }, [render.studioMist]);
  const jets = render.renderStudio?.look;   // "Jets" and "Jet thickness" of the Render tab
  useEffect(() => { sceneRef.current?.setJetLook({ smooth: jets?.jetLook === "smooth", width: jets?.jetWidth }); }, [jets?.jetLook, jets?.jetWidth]);
  useEffect(() => { sceneRef.current?.setCameraTrack(track, viewThrough && !freeLook); }, [track, viewThrough, freeLook]);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return undefined;
    scene.setClock(() => {
      const t = current.current.time;
      preview.history.prune(t);
      return t;
    });
    return () => scene.setClock(null);
  }, [preview.history]);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.frameAll();
    setFreeLook(false);
  }, [frame]);

  useEffect(() => {
    let animation;
    const draw = () => {
      const scene = sceneRef.current, element = overlay.current, host = wrapper.current;
      if (!scene || !element || !host) return;
      const rect = host.getBoundingClientRect();
      element.width = rect.width; element.height = rect.height;
      const ctx = element.getContext('2d');
      const selection = new Set(current.current.selected);
      hitPoints.current = fixtures.map(f => {
        const point = new Vector3((Number(f.x) || 0) - center.cx, Number(f.z) || .1, (Number(f.y) || 0) - center.cy).project(scene.camera);
        return { id: f.id, x: (point.x + 1) * rect.width / 2, y: (1 - point.y) * rect.height / 2, z: point.z };
      }).filter(p => p.z > -1 && p.z < 1);
      hitPoints.current.forEach(p => {
        if (!selection.has(p.id)) return;
        ctx.strokeStyle = '#ffe39b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.stroke();
      });
      animation = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animation);
  }, [fixtures, center]);

  return <div className="sp-preview" ref={wrapper}
    onPointerDown={e => { start.current = [e.clientX, e.clientY]; if (viewThrough) setFreeLook(true); }}
    onPointerUp={e => {
      if (!start.current || Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 4 || !wrapper.current) return;
      const rect = wrapper.current.getBoundingClientRect();
      const point = hitPoints.current.filter(p => Math.hypot(p.x - (e.clientX - rect.left), p.y - (e.clientY - rect.top)) < 16).sort((a, b) => a.z - b.z)[0];
      if (point) current.current.onSelect([point.id], e.shiftKey || e.ctrlKey);
    }}>
    {viewThrough && freeLook && <button type="button" className="sp-free-view-chip" onClick={() => setFreeLook(false)}
      style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: '#0f3346', color: '#33d6ff', border: '1px solid #33d6ff', borderRadius: 12, padding: '3px 12px', fontSize: 11, cursor: 'pointer' }}>
      Free view · Back to camera</button>}
    <canvas ref={overlay} className="sp-preview-overlay" />
    <span className="sp-preview-caption">{preview.error || `Studio-quality 3D preview · click to select · drag to orbit${preview.nonvisual ? ` · ${preview.nonvisual} nonvisual clips in timeline` : ''}`}</span>
  </div>;
}
