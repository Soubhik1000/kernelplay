# ShapeRenderer

`ShapeRenderer` is a built-in component in `kernelplay-js` that allows you to draw 2D shapes directly in your scene.

It is useful for creating simple objects, UI elements, debug visuals, collision indicators, and procedural graphics without needing external images or sprites.

You can create rectangles, circles, ellipses, triangles, polygons, and lines. You can also customize their fill color, stroke color, line width, and other properties at runtime.

## Importing

`ShapeRenderer` is included in the core `kernelplay-js` package, so you don't need to install an additional renderer package.

```js
import { ShapeRenderer } from "kernelplay-js";
```

## Creating a Shape

To render a shape, create an entity and attach a `ShapeRenderer` component to it.

```js
const entity = new Entity("Shape");

entity.addComponent(
    new ShapeRenderer({
        shape: "rectangle",
        width: 100,
        height: 100,
        color: "#ff0000"
    })
);

scene.addEntity(entity);
```

The `type` property determines which shape will be drawn. The following sections demonstrate the available shape types.

## Supported Shapes

### Rectangle

Draws a rectangular shape using the specified width and height.

```js
const rect = new Entity("Rectangle");

rect.addComponent(
    new ShapeRenderer({
        shape: "rectangle",
        width: 120,
        height: 80,
        color: "#ff0000"
    })
);

scene.addEntity(rect);
```

### Circle

Draws a circle using the specified radius.

```js
const circle = new Entity("Circle");

circle.addComponent(
    new ShapeRenderer({
        shape: "circle",
        radius: 50,
        color: "#00ff00"
    })
);

scene.addEntity(circle);
```

### Ellipse

Draws an ellipse with independently configurable horizontal and vertical radii.

```js
const ellipse = new Entity("Ellipse");

ellipse.addComponent(
    new ShapeRenderer({
        shape: "ellipse",
        radiusX: 70,
        radiusY: 40,
        color: "#0000ff"
    })
);

scene.addEntity(ellipse);
```

### Rounded Rectangle

Draws a rectangle with rounded corners.

```js
const roundedRect = new Entity("RoundedRectangle");

roundedRect.addComponent(
    new ShapeRenderer({
        shape: "roundedrect",
        width: 120,
        height: 80,
        radius: 15,
        color: "#ff9900"
    })
);

scene.addEntity(roundedRect);
```

### Triangle

Draws a triangle using the configured dimensions.

```js
const triangle = new Entity("Triangle");

triangle.addComponent(
    new ShapeRenderer({
        shape: "triangle",
        width: 100,
        height: 100,
        color: "#9900ff"
    })
);

scene.addEntity(triangle);
```

### Polygon

Draws a polygon using a collection of points.

```js
const polygon = new Entity("Polygon");

polygon.addComponent(
    new ShapeRenderer({
        shape: "polygon",
        points: [
            { x: 0, y: -50 },
            { x: 50, y: 0 },
            { x: 0, y: 50 },
            { x: -50, y: 0 }
        ],
        color: "#00ffff"
    })
);

scene.addEntity(polygon);
```

### Line

Draws a line between two points.

```js
const line = new Entity("Line");

line.addComponent(
    new ShapeRenderer({
        shape: "line",
        points: [
            { x: -50, y: 0 },
            { x: 50, y: 0 }
        ],
        color: "#ffffff",
        lineWidth: 4
    })
);

scene.addEntity(line);
```

## Fill and Stroke

`ShapeRenderer` supports both filled shapes and outlined shapes. You can configure the fill color, stroke color, and line width to achieve different visual styles.

### Filled Shape

Use the `color` property to specify the shape's fill color.

```js
const filledShape = new Entity("FilledShape");

filledShape.addComponent(
    new ShapeRenderer({
        shape: "rectangle",
        width: 100,
        height: 100,
        color: "#ff0000"
    })
);

scene.addEntity(filledShape);
```

### Outline Only

You can create an outline-only shape by disabling its fill and specifying a stroke color.

```js
const outlineShape = new Entity("OutlineShape");

outlineShape.addComponent(
    new ShapeRenderer({
        shape: "rectangle",
        width: 100,
        height: 100,
        fill: false,
        stroke: "#00ff00",
        lineWidth: 3
    })
);

scene.addEntity(outlineShape);
```

### Fill and Stroke Together

You can combine a fill color and an outline to create more detailed shapes.

```js
const styledShape = new Entity("StyledShape");

styledShape.addComponent(
    new ShapeRenderer({
        shape: "circle",
        radius: 50,
        color: "#0000ff",
        stroke: "#ffffff",
        lineWidth: 4
    })
);

scene.addEntity(styledShape);
```

## Updating Shapes at Runtime

You can modify a shape's appearance while the game is running. This is useful for animations, interactive objects, health indicators, and other dynamic visuals.

```js
const shape = new Entity("DynamicShape");

const renderer = new ShapeRenderer({
    shape: "rectangle",
    width: 100,
    height: 100,
    color: "#ff0000"
});

shape.addComponent(renderer);
scene.addEntity(shape);

// Update the shape's appearance
renderer.setColor("#00ff00");
renderer.setSize(150, 150);
```

Refer to the API documentation for the complete list of supported properties and methods.

## Related Documentation

- [Components](../components.md) — Learn about components and how to use them.
- [Transform Component](../components/transform.md) — Control an entity's position, rotation, and scale.
- [Sprite Component](../components/sprite.md) — Render image-based graphics.
- [Camera Component](../components/camera.md) — Control the game camera.
