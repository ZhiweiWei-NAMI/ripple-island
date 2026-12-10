import { ACTOR_VISUAL_CATALOG } from "../actors/visualChoices";
import { OUTER } from "../game/campaign-types";
import type { AppearancePrefs } from "./asset-preferences";
import { Icon } from "./icons";
import "./asset-book.css";
// The set of choices is the renderer registry, **not** the thumbnails. These
// names resolve only optional lossless crops from the actual field camera.
const thumbnails = import.meta.glob<string>("./art-proofs/*.webp", {
  eager: true,
  query: "?inline",
  import: "default",
});
export function AssetBook({
  prefs,
  seals,
  select,
}: {
  prefs: AppearancePrefs;
  seals: number;
  select: (key: string, id: string) => void;
}) {
  if (!prefs.unlocked)
    return (
      <p className="pf-art-locked" data-art-locked>
        <Icon name="lock" />
        <span>素材版本 · 集齐五座外岛钥印后开放</span>
        <small>
          {seals}/{OUTER.length}
        </small>
      </p>
    );
  const entries = ACTOR_VISUAL_CATALOG.filter((e) => e.options.length > 1);
  return (
    <section
      className="pf-art-book"
      aria-labelledby="pf-art-title"
      data-art-book
    >
      <header>
        <div>
          <small>群岛图鉴</small>
          <h2 id="pf-art-title">素材版本</h2>
        </div>
        <span className="pf-art-seal" aria-label="此浏览器已获得五印奖励">
          五印纪念
        </span>
      </header>
      {!entries.length && <p>本版还没有其他可选素材。</p>}
      {entries.map((entry) => (
        <fieldset
          key={entry.key}
          className="pf-art-entry"
          data-asset-key={entry.key}
        >
          <legend>{entry.label}</legend>
          <div className="pf-art-choices">
            {entry.options.map((opt) => {
              const active =
                (prefs.choices[entry.key] || entry.defaultId) === opt.id;
              // Option IDs are scoped to the actor. "astra-original" exists for both
              // the moss hopper and sea lantern and must not share an actor photo.
              const src =
                thumbnails[`./art-proofs/${entry.key}--${opt.id}.webp`] ??
                (entry.key === "moss-hopper"
                  ? thumbnails[`./art-proofs/${opt.id}.webp`]
                  : undefined);
              return (
                <label
                  key={opt.id}
                  className={
                    "pf-art-option" + (active ? " pf-art-selected" : "")
                  }
                >
                  <input
                    type="radio"
                    name={"art-option:" + entry.key}
                    value={opt.id}
                    aria-label={opt.label}
                    checked={active}
                    onChange={() => select(entry.key, opt.id)}
                  />
                  {src && (
                    <span className="pf-art-photo" aria-hidden="true">
                      <img
                        src={src}
                        alt=""
                        width="92"
                        height="118"
                        draggable={false}
                      />
                    </span>
                  )}
                  <span className="pf-art-option-body">
                    <strong>{opt.label}</strong>
                    <small>{active ? "已选" : "选择"}</small>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <p className="pf-art-foot">
        逐项选择，继续时生效。只换外观，不改游记或难度。
      </p>
      {!prefs.durable && (
        <p className="pf-art-storage" role="status">
          浏览器未允许保存偏好，这次打开仍可使用。
        </p>
      )}
    </section>
  );
}
