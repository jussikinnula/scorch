import React from "react";

import LogoArt, { LOGO_VARIANTS } from "../components/LogoArt";

/**
 * A trial of a fiercer logo (issue 217): the variants side by side, each large over the picture of the front page,
 * small as in the header, and as the mark of the icons at 64 and 16 pixels. Not linked from anywhere: it is for
 * choosing the look, and the logo of the game itself is not changed by it.
 */
export default function Logo() {
  return (
    <section className="view logo">
      <h2>Logo</h2>
      <p>
        Variants of a fiercer logo, to choose from. Each is shown as on the front page, as in the header and as an icon.
        They are drawn as SVG with the font of the name, so they are sharp at every size and weigh next to nothing.
      </p>
      <p>
        What SVG does not reach: painted molten metal with real depth, dents that bend a reflection, and smoke or flames
        around the letters. Those would need a picture rendered in a 3D program or painted, saved at several sizes up to
        8K.
      </p>
      {LOGO_VARIANTS.map((variant) => {
        const current = variant.id === "A";
        return (
          <article key={variant.id} className="logo__variant" aria-label={`Variant ${variant.id}`}>
            <h3>
              {variant.id}: {variant.name}
            </h3>
            <p>{variant.description}</p>
            {variant.limits && <p className="logo__limits">{variant.limits}</p>}
            <div className="logo__hero">
              {current ? (
                <p className="home__title">Scorch</p>
              ) : (
                <LogoArt variant={variant.id} className="logo__word" />
              )}
            </div>
            <div className="logo__sizes">
              <figure>
                <div className="logo__plate">
                  {current ? (
                    <span className="app__title">Scorch</span>
                  ) : (
                    <LogoArt variant={variant.id} small className="logo__small" />
                  )}
                </div>
                <figcaption>Header</figcaption>
              </figure>
              {[64, 16].map((size) => (
                <figure key={size}>
                  <div className="logo__plate">
                    {current ? (
                      <img
                        className="logo__icon"
                        src={`${import.meta.env.BASE_URL}favicon.svg`}
                        width={size}
                        height={size}
                        alt="Scorch"
                      />
                    ) : (
                      <span className="logo__icon" style={{ width: size, height: size }}>
                        <LogoArt variant={variant.id} kind="mark" small />
                      </span>
                    )}
                  </div>
                  <figcaption>{size} px</figcaption>
                </figure>
              ))}
            </div>
          </article>
        );
      })}
    </section>
  );
}
