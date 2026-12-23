22. Authoring and building application tokens
---------------------------------------------

Status
======

Proposed

Context
=======

`ADR 0021: Support application tokens <0021-support-application-tokens.rst>`__
added support for emitting unprefixed application CSS variables from a brand
packages. It ADR kept its scope to the **brand-package side** and required no
changes on the **application side**  - Open edX micro-frontends (MFEs),
XBlocks, and other frontend packages that expose customizable CSS variables.

As a result, applications continue to introduce CSS variables ad hoc directly
in stylesheets. For example, ``frontend-app-catalog`` writes:

.. code-block:: scss

  background-color: var(--catalog-home-page-banner-background-color, var(--pgn-color-gray-500));

This creates several gaps:

* **CSS variables are invented inline.** Variables are introduced wherever a
  stylesheet needs one, often with repeated fallback expressions that can
  drift out of sync across rules or components.
* **No canonical source of documentation or discovery.** Brand package authors
  and designers must search through application stylesheets to find which
  variables exist, what type each expects, its default, and what it affects.
* **Format mismatch with brand packages.** Brand authors override application
  variables using W3C DTCG design tokens under ``apps/<app-name>/``, whereas
  applications maintain no token definitions or structured metadata
  (``$type``, ``$description``).

Prior art in `open-craft/xblocks-exemplar PR #19
<https://github.com/open-craft/xblocks-exemplar/pull/19>`__ demonstrated a
practical way to close these gaps: declaring customizable CSS variables as
DTCG design tokens and compiling them into CSS variables using Paragon's Style
Dictionary primitives, allowing the ``tokens/`` directory itself to serve as
canonical documentation. This ADR standardizes that pattern for Open edX
applications and brings the build step into Paragon's CLI.

Decision
========

Paragon consumers (MFEs, XBlocks, and other frontend packages)
will author customizable CSS variables as design tokens in a
``tokens/`` directory, compile them into a CSS file imported by the
application via Paragon CLI tooling, and emit default declarations under
``:where(:root, :host)``.

The decision breaks down into three sub-decisions.

1. Applications author customizable CSS variables as design tokens in ``tokens/``
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

In applications adopting this pattern, customizable CSS variables are declared
as W3C DTCG design tokens (with ``$type``, ``$value``, and ``$description``)
inside a ``tokens/`` directory — for example, ``tokens/`` at the root of an
MFE repository, or ``<component>/tokens/`` in multi-component packages such as
XBlock repositories. Both ``.json`` and ``.toml`` token files are supported,
matching ``paragon build-tokens``.

Following ADR 0021 Decision 1, token paths emit unprefixed CSS variables
(dots replaced by hyphens). Applications may organize files and nest token
paths however needed to match existing CSS variable names 1:1, preserving
backward compatibility.

Because every customizable CSS variable is declared in ``tokens/`` with
``$type``, ``$value``, and ``$description``, that directory serves as the
canonical, up-to date documentation of the application's theming surface
without any manual syncing. Style Dictionary also preserves ``$description``
values as inline comments in the generated CSS. Applications import the
generated CSS file at their stylesheet entrypoint and consume variables
*without* inline fallbacks.

For example, declaring a token in ``tokens/home-page.json`` (``.toml`` is
equally supported):

.. code-block:: json

  {
    "catalog": {
      "home-page": {
        "banner": {
          "background-color": {
            "$type": "color",
            "$value": "{color.gray.500}",
            "$description": "Background color of the catalog home page banner."
          }
        }
      }
    }
  }

emits:

.. code-block:: css

  :where(:root, :host) {
    --catalog-home-page-banner-background-color: var(--pgn-color-gray-500); /** Background color of the catalog home page banner. */
  }

and is consumed directly in the application stylesheet:

.. code-block:: scss

  background-color: var(--catalog-home-page-banner-background-color);

.. note::
  JSON is primarily used to align with the W3C DTCG spec. Paragon's CLI
  supports both JSON and TOML.

**Rejected alternative: keep ad-hoc CSS variables with separate docs or
mandatory per-MFE documentation sites.** Explicitly maintained tables drift
from stylesheets and duplicate defaults, while mandatory per-repository doc
sites add unnecessary tooling overhead. Token files in ``tokens/`` work
as a single source of truth, resolve defaults during built time, and acts
as base for any future documentation.

**Rejected alternative: statically extract CSS variables from SCSS
``var(--..., fallback)`` usages.** Extraction still permits variables to be
invented inline with conflicting fallbacks, lacks ``$type`` and
``$description`` metadata, and loses build-time validation against Paragon's
token vocabulary.

2. Paragon provides a dedicated ``paragon build-app-tokens`` CLI command
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Paragon will provide a dedicated CLI subcommand,
``paragon build-app-tokens``, so applications do not maintain custom Style
Dictionary scripts or import internal Paragon modules.

The command reuses Paragon's Style Dictionary app pipeline: it accepts
configurable input and output paths, emits the application's own tokens
unprefixed, and preserves references to Paragon tokens as ``var(--pgn-…)``.
By default it performs **strict source-only emission**, emitting only the
application's own custom properties so applications never re-emit ``--pgn-*``
declarations that could override the active runtime Paragon theme. Consistent
with ADR 0021 Decision 3, it temporarily includes ``themes/light/`` for
reference resolution until `issue #4275
<https://github.com/openedx/paragon/issues/4275>`__ decouples semantic token
declarations from theme-specific values.

**Rejected alternative: per-repository Style Dictionary scripts.** Maintaining
bespoke build scripts in each application duplicates boilerplate and couples
repositories to internal Paragon module paths that may change across upgrades.

**Rejected alternative: overload ``paragon build-tokens``.**
``paragon build-tokens`` is built around brand packages (``core/``,
``themes/<variant>/``, ``apps/<app>/``, and ``index.css``). Reusing it
directly forces awkward flags and conflates two distinct workflows.

3. Default application tokens emit under ``:where(:root, :host)``
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

By default, ``paragon build-app-tokens`` wraps emitted custom-property
declarations in ``:where(:root, :host)`` rather than ``:root, :host`` or a
wrapper class. This makes the override cascade with ADR 0021 safe regardless of
load order:

* Brand packages emit application token overrides on ``:root, :host``
  (specificity ``(0, 1, 0)``) inside ``dist/<variant>.min.css``.
* If an application emits defaults on ``:root, :host``, stylesheet load order
  determines the winner — fragile whenever chunks or theme stylesheets load
  dynamically.
* If an application emits defaults on a wrapper class (e.g., ``.my-mfe``), CSS
  custom property inheritance causes the descendant declaration to *always*
  beat an inherited ``:root`` brand override regardless of specificity or load
  order.
* Emitting defaults under ``:where(:root, :host)`` (specificity ``(0, 0, 0)``)
  guarantees that any brand ``:root, :host`` declaration (``(0, 1, 0)``)
  unconditionally wins regardless of load order, while application defaults
  apply whenever no override is present.
* Including ``:host`` alongside ``:root`` allows application token defaults
  to apply inside Shadow DOM trees (such as XBlocks), where ``:root`` matches
  nothing. Note that this assumes the brand theme stylesheet (emitting
  ``:root, :host``) is also loaded in the same Shadow DOM scope; if brand
  overrides are only loaded on the outer document's ``:root``, a direct
  ``:host`` declaration inside the Shadow DOM will shadow the inherited
  outer override (the same inheritance caveat as a wrapper class).

*Implementation note:* Paragon's ``css/custom-variables`` formatter currently
hardcodes ``:root, :host``, so implementing this requires adding an optional
``selector`` option (defaulting to ``:root, :host`` to leave
``paragon build-tokens`` output unchanged).

**Rejected alternative: emit application defaults under ``:root, :host`` or a
wrapper class selector.** Emitting on ``:root, :host`` introduces load-order
fragility, and emitting on a wrapper class breaks ADR 0021 ``:root`` brand
overrides via CSS custom property inheritance.

Consequences
============

* **Single source of truth and immediate discoverability.** Customizable CSS
  variables are declared once in ``tokens/`` with ``$type``, ``$value``, and
  ``$description`` — mirroring ADR 0021's brand-side ``apps/<app-name>/``
  format — instead of invented inline with duplicated fallbacks.

* **Load-order-independent cascade and theme safety.** ``:where(:root, :host)``
  and strict source-only emission ensure brand ``:root, :host`` overrides
  always win and applications do not clobber runtime ``--pgn-*`` theme
  variables.

* **New public CLI maintenance surface for Paragon.** Paragon commits to
  maintaining and testing ``paragon build-app-tokens``, along with an optional
  ``selector`` extension to ``css/custom-variables``.

* **Inherited ``themes/light/`` reference dependency.** Like ADR 0021, app
  token builds temporarily include ``themes/light/`` for reference resolution
  until `issue #4275 <https://github.com/openedx/paragon/issues/4275>`__
  lands.

* **Incremental, flexible adoption.** No flag-day migration is required.
  Applications decide whether to generate the CSS artifact during build
  (gitignored) or commit it marked ``linguist-generated=true`` with a
  freshness check. Automated linting for undeclared ``var(--…)`` usages
  remains a complementary future follow-up.

Resources
=========

* `ADR 0021 — Support application tokens
  <0021-support-application-tokens.rst>`__
* `ADR 0019 — Scaling Paragon's styles architecture with design tokens
  <0019-scaling-styles-with-design-tokens.rst>`__
* `open-craft/xblocks-exemplar PR #19 — feat: theme token variants via design
  tokens <https://github.com/open-craft/xblocks-exemplar/pull/19>`__
* `Issue #4274 — Handle non-pgn-prefixed tokens from MFEs
  <https://github.com/openedx/paragon/issues/4274>`__
* `Issue #4275 — Decouple semantic token declarations from theme-specific
  values <https://github.com/openedx/paragon/issues/4275>`__
