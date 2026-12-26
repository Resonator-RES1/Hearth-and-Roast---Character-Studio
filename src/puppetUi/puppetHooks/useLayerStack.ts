import { useCallback, useMemo, useState } from 'react';
import { solveCapsuleDepthOrder } from '../../puppetEngine/capsuleEngine';
import { LAYER_MANIFEST } from '../../puppetEngine/constants';
import type { ActiveViewFilter, CapsuleLayerId, Direction4, LayerGroupId } from '../../puppetEngine/types';

export function useLayerStack(
  activeView: ActiveViewFilter,
  pushToast: (msg: string) => void,
  hatEquipped = false,
  tucked = false,
  twoHandedProp = false
) {
  const [hiddenLayers, setHiddenLayers] = useState<Set<CapsuleLayerId>>(() => new Set());
  const [soloLayers, setSoloLayers] = useState<Set<CapsuleLayerId>>(() => new Set());
  const [layerOpacity, setLayerOpacity] = useState<Record<CapsuleLayerId, number>>(
    () =>
      Object.fromEntries(LAYER_MANIFEST.map((m) => [m.id, 1])) as Record<CapsuleLayerId, number>
  );
  const [userLayerOrder, setUserLayerOrder] = useState<CapsuleLayerId[]>(() =>
    LAYER_MANIFEST.map((m) => m.id)
  );
  const [useManualOrderOverride, setUseManualOrderOverride] = useState<boolean>(false);

  const inspectDir: Direction4 = activeView === 'ALL' ? 'SE' : activeView;
  const inspectedDepth = useMemo(
    () =>
      solveCapsuleDepthOrder(inspectDir, userLayerOrder, useManualOrderOverride, {
        hatEquipped,
        tucked,
        twoHandedProp,
      }),
    [inspectDir, userLayerOrder, useManualOrderOverride, hatEquipped, tucked, twoHandedProp]
  );

  const handleToggleLayerHidden = useCallback((id: CapsuleLayerId) => {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleLayerSolo = useCallback((id: CapsuleLayerId) => {
    setSoloLayers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleClearSolo = useCallback(() => {
    setSoloLayers(new Set());
  }, []);

  const handleToggleGroupVisibility = useCallback((group: LayerGroupId) => {
    const groupIds = LAYER_MANIFEST.filter((m) => m.group === group).map((m) => m.id);
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      const allHidden = groupIds.every((id) => next.has(id));
      groupIds.forEach((id) => {
        if (allHidden) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  }, []);

  const handleReorderLayer = useCallback((src: CapsuleLayerId, dest: CapsuleLayerId) => {
    if (src === dest) return;
    setUserLayerOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(src);
      const toIdx = next.indexOf(dest);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  }, []);

  const handleNudgeLayerOrder = useCallback((id: CapsuleLayerId, delta: -1 | 1) => {
    setUserLayerOrder((prev) => {
      const idx = prev.indexOf(id);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }, []);

  const handleChangeLayerOpacity = useCallback((id: CapsuleLayerId, opacity: number) => {
    setLayerOpacity((prev) => ({ ...prev, [id]: opacity }));
  }, []);

  const handleResetLayers = useCallback(() => {
    setUserLayerOrder(LAYER_MANIFEST.map((m) => m.id));
    setUseManualOrderOverride(false);
    setHiddenLayers(new Set());
    setSoloLayers(new Set());
    setLayerOpacity(
      Object.fromEntries(LAYER_MANIFEST.map((m) => [m.id, 1])) as Record<CapsuleLayerId, number>
    );
    pushToast('Reset L01–L16 (L07a/L07b) layers');
  }, [pushToast]);

  return {
    inspectDir,
    inspectedDepth,
    hiddenLayers,
    soloLayers,
    layerOpacity,
    userLayerOrder,
    useManualOrderOverride,
    toggleManualOrderOverride: () => setUseManualOrderOverride((v) => !v),
    handleToggleLayerHidden,
    handleToggleLayerSolo,
    handleClearSolo,
    handleToggleGroupVisibility,
    handleReorderLayer,
    handleNudgeLayerOrder,
    handleChangeLayerOpacity,
    handleResetLayers,
  };
}
