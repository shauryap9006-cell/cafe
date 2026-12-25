import { useLayoutEffect, useRef } from "preact/hooks";
import { flyElement, packBasketItems, spriteStyle } from "../../lib/traysLayout.js";

export function PackedBox({ basket, productsMap, w, h, most, arrivals, onPick, gone }) {
  const ref = useRef();
  const prevKeys = useRef(null);
  const packed = packBasketItems(basket, productsMap, w, h, most);

  useLayoutEffect(() => {
    const oldKeys = prevKeys.current;
    prevKeys.current = new Set(packed.map((item) => item.key));
    if (!arrivals?.current.length || !ref.current?.offsetParent) return;
    for (const item of packed) {
      if (oldKeys?.has(item.key)) continue;
      const boxEl = ref.current.closest(".box, .peek");
      const target = ref.current.querySelector(`[data-packed="${item.key}"]`);
      flyElement(target, arrivals.current.shift(), () => {
        boxEl?.animate(
          [{ transform: "none" }, { transform: "translateY(3px)" }, { transform: "none" }],
          { duration: 150, easing: "ease-out" },
        );
      });
    }
  });

  return (
    <div ref={ref} class="packed" style={{ width: `${w}px`, height: `${h}px` }}>
      {packed.map((item) => {
        const p = productsMap[item.id];
        if (!p) return null;
        return (
          <span
            key={item.key}
            class={gone ? "gone" : `bun${onPick ? "" : " is-still"}`}
            data-packed={item.key}
            title={onPick ? `Put the ${p.name.toLowerCase()} back` : undefined}
            onClick={onPick ? (e) => onPick(item.id, e.currentTarget) : undefined}
            style={{
              left: `${item.x}px`,
              top: `${item.y}px`,
              "--turn": `${item.turn.toFixed(1)}deg`,
              ...spriteStyle(p, item.i, item.w, "px", gone),
            }}
          >
            <i />
          </span>
        );
      })}
    </div>
  );
}

function Twine({ w, h }) {
  const vx = w * 0.2;
  const hy = h * (w > h ? 0.24 : 0.17);
  const paths = [
    "M0 0C-18 -34 -62 -40 -60 -14C-58 8 -22 6 0 0",
    "M0 0C16 -30 58 -44 62 -18C64 4 26 8 0 0",
    "M0 0C-8 16 -26 26 -30 46",
    "M0 0C10 14 18 30 40 38",
  ];
  const strand = (d, k) => (
    <g key={k}>
      <path d={d} class="cord-shade" />
      <path d={d} class="cord" />
      <path d={d} class="strand" />
    </g>
  );
  return (
    <svg class="twine" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <g class="twine-v">{strand(`M${vx} -3V${h + 3}`, "v")}</g>
      <g class="twine-h">{strand(`M-3 ${hy}H${w + 3}`, "h")}</g>
      <g transform={`translate(${vx} ${hy})`}>
        <g class="bow">
          {paths.map(strand)}
          <circle r="6" class="knot" />
        </g>
      </g>
    </svg>
  );
}

export function BoxFrame({ shut, tied, w, h, children }) {
  return (
    <div class={`box${shut ? " is-shut" : ""}`} style={{ "--bw": `${w}px`, "--bh": `${h}px` }}>
      <div class="floor">{children}</div>
      <i class="flap flap-l" />
      <i class="flap flap-r" />
      <i class="flap flap-t" />
      <i class="flap flap-b" />
      {tied && <Twine w={w} h={h} />}
    </div>
  );
}
