import { useEffect, useRef, useState } from "preact/hooks";
import "./cafe-floor.css";

// Alias only Osgood DB IDs that differ from cafe-floor-plan-3d.html DEFAULT_TABLES
const DB_TO_3D_ALIAS = {
  G1: "H6",
  G2: "L8",
};

const ZONE_LABELS = {
  bar: "Espresso bar",
  window: "Window seats",
  main: "Main room",
  group: "Group room",
  patio: "Garden patio",
};

function build3DTables(tables, defaultTables = []) {
  const geomById = new Map(defaultTables.map((t) => [t.id, t]));
  return tables
    .map((t) => {
      const geom = geomById.get(DB_TO_3D_ALIAS[t.id] || t.id);
      if (!geom) return null;
      return {
        ...geom,
        id: t.id,
        name: t.label,
        zone: ZONE_LABELS[t.zone] || t.zone,
        seats: t.seats,
      };
    })
    .filter(Boolean);
}

function buildStatuses(tables, bookedSet, blockedSet) {
  const map = {};
  for (const t of tables) {
    if (bookedSet.has(t.id)) map[t.id] = "occupied";
    else if (blockedSet.has(t.id)) map[t.id] = "reserved";
    else map[t.id] = "available";
  }
  return map;
}

function buildMeta(tables, bookingsMap, blocksMap) {
  const map = {};
  for (const t of tables) {
    const booking = bookingsMap?.[t.id] || null;
    const block = blocksMap?.[t.id] || null;
    if (booking || block) map[t.id] = { booking, block };
  }
  return map;
}

// Singleton host bus — keeps ONE pre-warmed WebGL iframe alive for instant opens
let activeSlot = null;
const hostListeners = new Set();
const repositionListeners = new Set();
const notifyHost = () => hostListeners.forEach((fn) => fn());
const notifyReposition = () => repositionListeners.forEach((fn) => fn());

export function CafeFloorHost({ tables = [], allowWarmup = true }) {
  const iframeRef = useRef(null);
  const wrapRef = useRef(null);
  const planRef = useRef(null);
  const mountedKeyRef = useRef("");
  const syncingRef = useRef(false);
  const liveSlotRef = useRef(null);
  const [shouldBoot, setShouldBoot] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);
  const [, bump] = useState(0);

  // Defer background 3D warm-up until initial preloader finishes so WebGL/Three.js never steals critical load bandwidth
  useEffect(() => {
    if (!allowWarmup || shouldBoot) return;
    const id = setTimeout(() => setShouldBoot(true), 250);
    return () => clearTimeout(id);
  }, [allowWarmup, shouldBoot]);

  // Detect offline CDN / blocked module scripts so ordering is never stuck
  useEffect(() => {
    if (!shouldBoot || iframeLoaded) return;
    const timer = setTimeout(() => {
      const hasApi = Boolean(iframeRef.current?.contentWindow?.CafeFloor?.mount);
      if (!hasApi) {
        setFallbackActive(true);
        notifyHost();
      }
    }, 8000);
    return () => clearTimeout(timer);
  }, [shouldBoot, iframeLoaded]);

  const positionOverSlot = () => {
    const box = wrapRef.current;
    if (!box) return;
    const slot = activeSlot;
    if (!slot?.el || fallbackActive) {
      box.style.visibility = "hidden";
      box.style.pointerEvents = "none";
      box.style.left = "-9999px";
      box.style.top = "0px";
      box.style.width = "1160px";
      box.style.height = "640px";
      box.style.clipPath = "none";
      return;
    }
    const rect = slot.el.getBoundingClientRect();
    const cs = getComputedStyle(slot.el);
    box.style.left = `${rect.left + slot.borderL}px`;
    box.style.top = `${rect.top + slot.borderT}px`;
    box.style.width = `${Math.max(100, rect.width - slot.borderL - slot.borderR)}px`;
    box.style.height = `${Math.max(100, rect.height - slot.borderT - slot.borderB)}px`;
    box.style.borderRadius = cs.borderRadius;
    box.style.zIndex = slot.adminMode ? "30" : "95";
    const navBottom = slot.adminMode ? 44 : 0;
    const clipTop = Math.max(0, navBottom - (rect.top + slot.borderT));
    box.style.clipPath = clipTop > 0 ? `inset(${clipTop}px 0 0 0)` : "none";
    box.style.visibility = "visible";
    box.style.pointerEvents = "auto";
  };

  useEffect(() => {
    const onChange = () => {
      if (activeSlot) setShouldBoot(true);
      if (activeSlot?.onFallbackChange) activeSlot.onFallbackChange(fallbackActive);
      bump((n) => n + 1);
    };
    hostListeners.add(onChange);
    repositionListeners.add(positionOverSlot);
    return () => {
      hostListeners.delete(onChange);
      repositionListeners.delete(positionOverSlot);
    };
  }, [fallbackActive]);

  // Forward Escape from inside the 3D iframe capture phase when no table is selected
  useEffect(() => {
    if (!iframeLoaded) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      const slot = liveSlotRef.current;
      if (!slot || slot.adminMode) return;
      if (!planRef.current?.getSelected?.()) {
        slot.onCloseModal?.();
      }
    };
    win.addEventListener("keydown", onKeyDown, true);
    return () => win.removeEventListener("keydown", onKeyDown, true);
  }, [iframeLoaded]);

  useEffect(() => {
    liveSlotRef.current = activeSlot;
    positionOverSlot();

    const win = iframeRef.current?.contentWindow;
    const api = win?.CafeFloor;
    const el = win?.document?.getElementById("cafe-plan");
    const useTables = activeSlot?.tables?.length ? activeSlot.tables : tables;

    if (iframeLoaded && !api?.mount) {
      setFallbackActive(true);
      activeSlot?.onFallbackChange?.(true);
      return;
    }
    if (!iframeLoaded || !api || !el || useTables.length === 0) return;
    if (fallbackActive) {
      setFallbackActive(false);
      activeSlot?.onFallbackChange?.(false);
    }

    const tableKey = useTables.map((t) => `${t.id}:${t.seats}:${t.label}`).join("|");
    const bookedSet = new Set(activeSlot?.bookedIds || []);
    const blockedSet = new Set(activeSlot?.blockedIds || []);
    const statuses = buildStatuses(useTables, bookedSet, blockedSet);
    const meta = buildMeta(useTables, activeSlot?.bookingsMap, activeSlot?.blocksMap);
    const adminMode = Boolean(activeSlot?.adminMode);
    const party = adminMode ? 0 : activeSlot?.partySize || 1;
    const activeId = activeSlot?.activeId || null;

    if (!planRef.current || mountedKeyRef.current !== tableKey) {
      planRef.current?.destroy?.();
      mountedKeyRef.current = tableKey;
      planRef.current = api.mount(el, {
        title: "Osgood Bakery",
        theme: "golden",
        paused: !activeSlot,
        party,
        adminMode,
        meta,
        tables: build3DTables(useTables, api.DEFAULT_TABLES || []),
        statuses,
        onPartyChange: (n) => {
          const s = liveSlotRef.current;
          if (!s || syncingRef.current || s.adminMode) return;
          if (n >= 1 && n <= 8) s.onPartyChange?.(n);
        },
        onSelect: (t) => {
          const s = liveSlotRef.current;
          if (!s || syncingRef.current) return;
          if (!t) {
            s.setLocalSelectedId(null);
            s.onSelectTable?.(null);
            return;
          }
          s.setLocalSelectedId(t.id);
          if (s.adminMode) {
            s.onSelectTable?.(t.id);
            return;
          }
          const bs = new Set(s.bookedIds || []);
          const bls = new Set(s.blockedIds || []);
          const dbTable = (s.tables || []).find((x) => x.id === t.id);
          if (dbTable && !bs.has(t.id) && !bls.has(t.id) && dbTable.seats >= (s.partySize || 1)) {
            s.onSelectTable?.(t.id);
          }
        },
        onReserve: (t) => {
          const s = liveSlotRef.current;
          if (!s || !t) return;
          s.setLocalSelectedId(t.id);
          const bs = new Set(s.bookedIds || []);
          const bls = new Set(s.blockedIds || []);
          if (s.adminMode) {
            if (!bs.has(t.id)) s.onToggleBlock?.(t.id, !s.blocksMap?.[t.id]);
            return;
          }
          const dbTable = (s.tables || []).find((x) => x.id === t.id);
          if (dbTable && !bs.has(t.id) && !bls.has(t.id) && dbTable.seats >= (s.partySize || 1)) {
            s.onSelectTable?.(t.id);
            s.onConfirm?.(t.id);
          }
        },
      });
    } else {
      planRef.current.setStatuses(statuses);
      planRef.current.setMeta(meta, adminMode);
      planRef.current.setParty(party);
      planRef.current.setPaused(!activeSlot);
    }

    if (activeSlot) {
      syncingRef.current = true;
      try {
        if ((activeId || null) !== (planRef.current.getSelected() || null)) {
          planRef.current.select(activeId || null);
        }
      } finally {
        syncingRef.current = false;
      }
    }
  });

  useEffect(() => {
    const syncRect = () => positionOverSlot();
    window.addEventListener("scroll", syncRect, { passive: true, capture: true });
    window.addEventListener("resize", syncRect, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncRect, { capture: true });
      window.removeEventListener("resize", syncRect);
      planRef.current?.destroy?.();
      planRef.current = null;
    };
  }, []);

  if (!shouldBoot) return null;

  return (
    <div
      ref={wrapRef}
      style={{
        position: "fixed",
        left: "-9999px",
        top: "0px",
        width: "1160px",
        height: "640px",
        visibility: "hidden",
        pointerEvents: "none",
        overflow: "hidden",
      }}
      aria-hidden={!activeSlot}
    >
      <iframe
        ref={iframeRef}
        class="cafe3d-frame"
        src="/cafe-floor-plan-3d.html"
        title="Osgood Bakery interactive 3D café floor plan"
        onLoad={() => {
          const hasApi = Boolean(iframeRef.current?.contentWindow?.CafeFloor?.mount);
          if (hasApi) {
            setFallbackActive(false);
            setIframeLoaded(true);
          } else {
            // Give module script a brief beat before triggering fallback
            setTimeout(() => {
              if (iframeRef.current?.contentWindow?.CafeFloor?.mount) {
                setFallbackActive(false);
                setIframeLoaded(true);
              } else {
                setFallbackActive(true);
                notifyHost();
              }
            }, 2500);
          }
        }}
      />
    </div>
  );
}

function FallbackTableList({ tables, bookedIds, blockedIds, selectedId, partySize, adminMode, onPick, onToggleBlock }) {
  const booked = new Set(bookedIds);
  const blocked = new Set(blockedIds);
  return (
    <div class="cafe-fallback">
      <p class="cafe-fallback-note">
        The 3D café view couldn&rsquo;t load (offline or blocked CDN). Pick any table below instead.
      </p>
      <div class="cafe-fallback-grid">
        {tables.map((t) => {
          const isBooked = booked.has(t.id);
          const isBlocked = blocked.has(t.id);
          const tooSmall = !adminMode && t.seats < partySize;
          const disabled = adminMode ? isBooked : isBooked || isBlocked || tooSmall;
          const active = selectedId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              class={`cafe-fb-btn${active ? " is-sel" : ""}${isBooked ? " is-busy" : isBlocked ? " is-held" : ""}`}
              disabled={disabled}
              onClick={() => {
                if (adminMode) onToggleBlock?.(t.id, !isBlocked);
                else onPick?.(t.id);
              }}
            >
              <b>{t.label}</b>
              <span>
                {ZONE_LABELS[t.zone] || t.zone} · {t.seats} seat{t.seats === 1 ? "" : "s"}
              </span>
              <em>
                {isBooked ? "Occupied" : isBlocked ? (adminMode ? "Held (tap to open)" : "Held") : tooSmall ? `Max ${t.seats}` : adminMode ? "Hold table" : active ? "Selected" : "Free"}
              </em>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CafeFloorPlan({
  tables = [],
  bookedIds = [],
  blockedIds = [],
  bookingsMap = null,
  blocksMap = null,
  selectedTableId = null,
  partySize = 1,
  theme = "trays",
  adminMode = false,
  onSelectTable,
  onPartyChange,
  onConfirm,
  onToggleBlock,
  onCloseModal,
}) {
  const slotRef = useRef(null);
  const [localSelectedId, setLocalSelectedId] = useState(null);
  const [useFallback, setUseFallback] = useState(false);
  const activeId = selectedTableId ?? localSelectedId;
  const slotObjRef = useRef(null);

  useEffect(() => {
    const el = slotRef.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const slot = {
      el,
      borderL: parseFloat(cs.borderLeftWidth) || 0,
      borderR: parseFloat(cs.borderRightWidth) || 0,
      borderT: parseFloat(cs.borderTopWidth) || 0,
      borderB: parseFloat(cs.borderBottomWidth) || 0,
      tables,
      bookedIds,
      blockedIds,
      bookingsMap,
      blocksMap,
      activeId,
      partySize,
      adminMode,
      onSelectTable,
      onPartyChange,
      onConfirm,
      onToggleBlock,
      onCloseModal,
      onFallbackChange: setUseFallback,
      setLocalSelectedId,
    };
    slotObjRef.current = slot;
    activeSlot = slot;
    notifyHost();

    // Geometry-only ResizeObserver avoids unnecessary Preact re-renders & iframe bridge syncs
    const ro = new ResizeObserver(() => notifyReposition());
    ro.observe(el);
    return () => {
      ro.disconnect();
      slotObjRef.current = null;
      if (activeSlot === slot) {
        activeSlot = null;
        notifyHost();
      }
    };
  }, []);

  useEffect(() => {
    const slot = slotObjRef.current;
    if (!slot) return;
    Object.assign(slot, {
      tables,
      bookedIds,
      blockedIds,
      bookingsMap,
      blocksMap,
      activeId,
      partySize,
      adminMode,
      onSelectTable,
      onPartyChange,
      onConfirm,
      onToggleBlock,
      onCloseModal,
    });
    notifyHost();
  }, [
    tables,
    bookedIds.join(","),
    blockedIds.join(","),
    bookingsMap,
    blocksMap,
    activeId,
    partySize,
    adminMode,
    onSelectTable,
    onPartyChange,
    onConfirm,
    onToggleBlock,
    onCloseModal,
  ]);

  return (
    <div class={`cafe-wrap theme-${theme}`}>
      <div class="cafe3d-shell" ref={slotRef}>
        {useFallback && (
          <FallbackTableList
            tables={tables}
            bookedIds={bookedIds}
            blockedIds={blockedIds}
            selectedId={activeId}
            partySize={partySize}
            adminMode={adminMode}
            onPick={(id) => {
              onSelectTable?.(id);
              onConfirm?.(id);
            }}
            onToggleBlock={onToggleBlock}
          />
        )}
      </div>
    </div>
  );
}
