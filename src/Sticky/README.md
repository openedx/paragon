---
title: 'Sticky'
type: 'component'
components:
- Sticky
categories:
- Content
status: 'New'
designStatus: 'Done'
devStatus: 'In progress'
notes: |
---

Makes elements remain at the top or bottom of the viewport, like a sticky navbar.

## Basic Usage

### Top positioning

```jsx live
<div style={{ display: 'flex', width: '100%', height: '400px', border: '2px dashed grey' }}>
  <Sticky>
    <div style={{ background: '#0000aa', width: '100%', height: '150px', color: '#ffffff'}}>
      Sticky to the top
    </div>
  </Sticky>
</div>
```

### Bottom positioning

```jsx live
<div style={{ display: 'flex', width: '100%', height: '400px', border: '2px dashed grey' }}>
  <Sticky position="bottom">
    <div style={{ background: '#aa0000', width: '100%', height: '150px', color: '#ffffff' }}>
      Sticky to the bottom
    </div>
  </Sticky>
</div>
```

### With scrolling content

`Sticky` is painted above positioned content that scrolls past it, using the same
`z-index` as the `sticky-top` utility class, so a heading stays visible above
cards scrolling under it:

```jsx live
<div style={{ height: '300px', overflow: 'auto', border: '2px dashed grey' }}>
  <Sticky className="bg-white p-3">Sticky heading</Sticky>
  {[1, 2, 3, 4].map((n) => (
    <Card key={n} className="m-3">
      <Card.Header title={`Card ${n}`} />
      <Card.Section>Scrolls under the sticky heading.</Card.Section>
    </Card>
  ))}
</div>
```

### With offset

Valid `offset` values are the same as for [the spacing classes](/foundations/spacing).

```jsx live
<div style={{ display: 'flex', width: '100%', height: '400px', border: '2px dashed grey' }}>
  <Sticky offset={3.5}>
    <div style={{ background: '#00aa00', width: '100%', height: '150px', color: '#ffffff' }}>
      Sticky with offset
    </div>
  </Sticky>
</div>
```