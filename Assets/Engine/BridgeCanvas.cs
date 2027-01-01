using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;
using UnityEngine;

namespace CraterLake
{
    internal sealed class BridgeCanvas
    {
        private Font font;
        private Color32[] atlas, pixels;
        private int atlasWidth, atlasHeight, width, height;

        private sealed class Gradient
        {
            internal float[] points;
            internal bool radial;
            internal readonly List<(float at, Color32 color)> stops = new();

            internal Color32 Sample(float x, float y)
            {
                var offset = new Vector2(x - points[1], y - points[2]);
                var delta = new Vector2(points[radial ? 4 : 3] - points[1], points[radial ? 5 : 4] - points[2]);
                var at = radial
                    ? (offset.magnitude - points[3]) / Mathf.Max(0.001f, points[6] - points[3])
                    : Vector2.Dot(offset, delta) / Mathf.Max(0.001f, delta.sqrMagnitude);
                if (stops.Count == 0) return default;
                var first = stops[0];
                for (var i = 1; i < stops.Count; i++)
                {
                    var next = stops[i];
                    if (at <= next.at)
                        return Color32.Lerp(first.color, next.color, Mathf.InverseLerp(first.at, next.at, at));
                    first = next;
                }
                return first.color;
            }
        }

        private struct Style
        {
            internal Color32 fill, stroke;
            internal Gradient gradient;
            internal int size;
            internal string align, baseline;
            internal Vector2 offset;
            internal float alpha, line;
        }

        internal Color32[] Draw(PictureData picture)
        {
            width = picture.width;
            height = picture.height;
            pixels = new Color32[width * height];
            if (picture.text?.look != null)
            {
                var panel = picture.text;
                var look = panel.look;
                Rect(0, 0, width, height, Ink(look.paper));
                // The same arithmetic as the browser's Panel.write.
                var line = (look.line > 0 ? look.line : 0.05f) / look.height * height;
                var margin = Mathf.Min(line * 0.6f, width * 0.08f);
                List<string> rows = null;
                for (; line > 8; line *= 0.92f)
                {
                    rows = Wrap(panel.text ?? "", Mathf.RoundToInt(line * 0.78f), width - margin * 2);
                    if (rows.Count * line + line * 0.4f <= height) break;
                }
                if (rows == null) return pixels;
                var rest = (height - rows.Count * line) / 2;
                var top = look.centred || rows.Count == 1 ? rest : Mathf.Min(margin, rest);
                var size = Mathf.RoundToInt(line * 0.78f);
                var ink = Ink(look.ink ?? "#f3f1e4");
                for (var i = 0; i < rows.Count; i++)
                    Text(rows[i], look.centred ? width / 2f : margin, top + (i + 0.5f) * line + size * 0.35f, size, ink,
                        look.centred ? "center" : "left");
                return pixels;
            }

            var style = new Style { fill = Color.black, stroke = Color.black, size = 10, alpha = 1, line = 1 };
            var stack = new Stack<Style>();
            var path = new List<Vector2>();
            var gradients = new Dictionary<int, Gradient>();
            foreach (var command in picture.drawing ?? System.Array.Empty<DrawCommand>())
            {
                var p = command.points;
                switch (command.op)
                {
                    case "save": stack.Push(style); break;
                    case "restore": if (stack.Count > 0) style = stack.Pop(); break;
                    case "createLinearGradient":
                    case "createRadialGradient":
                        gradients[(int)p[0]] = new Gradient { points = p, radial = command.op == "createRadialGradient" };
                        break;
                    case "addColorStop":
                        var stops = gradients[(int)p[0]].stops;
                        stops.Add((p[1], Ink(command.text)));
                        stops.Sort((a, b) => a.at.CompareTo(b.at));
                        break;
                    case "set":
                        switch (command.key)
                        {
                            case "fillStyle":
                                style.gradient = p?.Length > 0 ? gradients[(int)p[0]] : null;
                                style.fill = Ink(command.text);
                                break;
                            case "strokeStyle": style.stroke = Ink(command.text); break;
                            case "font":
                                var size = Regex.Match(command.text ?? "", @"[0-9]+(?=px)");
                                if (size.Success) style.size = int.Parse(size.Value, CultureInfo.InvariantCulture);
                                break;
                            case "textAlign": style.align = command.text; break;
                            case "textBaseline": style.baseline = command.text; break;
                            case "globalAlpha": style.alpha = p[0]; break;
                            case "lineWidth": style.line = p[0]; break;
                        }
                        break;
                    case "translate": style.offset += new Vector2(p[0], p[1]); break;
                    case "clearRect": Rect(p[0], p[1], p[2], p[3], default, true); break;
                    case "fillRect":
                        var left = p[0] + style.offset.x;
                        var top = p[1] + style.offset.y;
                        if (style.gradient == null)
                            Rect(left, top, p[2], p[3], Opacity(style.fill, style.alpha));
                        else
                            for (var row = Mathf.Max(0, Mathf.FloorToInt(top)); row < Mathf.Min(height, Mathf.CeilToInt(top + p[3])); row++)
                            for (var col = Mathf.Max(0, Mathf.FloorToInt(left)); col < Mathf.Min(width, Mathf.CeilToInt(left + p[2])); col++)
                                Pixel(col, row, Opacity(style.gradient.Sample(col - style.offset.x, row - style.offset.y), style.alpha));
                        break;
                    case "strokeRect":
                        var x = p[0] + style.offset.x;
                        var y = p[1] + style.offset.y;
                        var ink = Opacity(style.stroke, style.alpha);
                        Rect(x, y, p[2], style.line, ink);
                        Rect(x, y + p[3] - style.line, p[2], style.line, ink);
                        Rect(x, y, style.line, p[3], ink);
                        Rect(x + p[2] - style.line, y, style.line, p[3], ink);
                        break;
                    case "fillText":
                    case "strokeText":
                        var baseline = style.baseline == "top" ? style.size : style.baseline == "middle" ? style.size * 0.4f : 0;
                        Text(command.text, p[0] + style.offset.x, p[1] + style.offset.y + baseline,
                            style.size, Opacity(command.op == "fillText" ? style.fill : style.stroke, style.alpha), style.align);
                        break;
                    case "beginPath": path.Clear(); break;
                    case "moveTo":
                    case "lineTo": path.Add(style.offset + new Vector2(p[0], p[1])); break;
                    case "arc":
                        for (var i = 0; i <= 24; i++)
                        {
                            var a = Mathf.Lerp(p[3], p[4], i / 24f);
                            path.Add(style.offset + new Vector2(p[0] + Mathf.Cos(a) * p[2], p[1] + Mathf.Sin(a) * p[2]));
                        }
                        break;
                    case "closePath": if (path.Count > 0) path.Add(path[0]); break;
                    case "stroke":
                        for (var i = 1; i < path.Count; i++)
                        {
                            var distance = Mathf.Max(1, Mathf.CeilToInt(Vector2.Distance(path[i - 1], path[i])));
                            for (var j = 0; j <= distance; j++)
                            {
                                var point = Vector2.Lerp(path[i - 1], path[i], (float)j / distance);
                                Rect(point.x, point.y, style.line, style.line, Opacity(style.stroke, style.alpha));
                            }
                        }
                        break;
                    case "fill": Polygon(path, Opacity(style.fill, style.alpha)); break;
                }
            }
            return pixels;
        }

        private List<string> Wrap(string text, int size, float room)
        {
            var rows = new List<string>();
            foreach (var paragraph in text.Split('\n'))
            {
                var row = "";
                foreach (var word in paragraph.Split(' '))
                {
                    var longer = row == "" ? word : row + " " + word;
                    if (row != "" && Length(longer, size) > room)
                    {
                        rows.Add(row);
                        row = word;
                    }
                    else row = longer;
                }
                rows.Add(row);
            }
            return rows;
        }

        private float Length(string text, int size)
        {
            font ??= Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            size = Mathf.Clamp(size, 8, 128);
            font.RequestCharactersInTexture(text, size);
            var length = 0f;
            foreach (var c in text)
                if (font.GetCharacterInfo(c, out var glyph, size)) length += glyph.advance;
            return length;
        }

        private void Text(string text, float x, float y, int size, Color32 ink, string align)
        {
            if (string.IsNullOrEmpty(text)) return;
            font ??= Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            size = Mathf.Clamp(size, 8, 128);
            font.RequestCharactersInTexture(text, size);
            var texture = font.material.mainTexture;
            var target = RenderTexture.GetTemporary(texture.width, texture.height, 0, RenderTextureFormat.ARGB32);
            Graphics.Blit(texture, target);
            var old = RenderTexture.active;
            RenderTexture.active = target;
            var copy = new Texture2D(texture.width, texture.height, TextureFormat.RGBA32, false);
            copy.ReadPixels(new Rect(0, 0, texture.width, texture.height), 0, 0);
            atlas = copy.GetPixels32();
            atlasWidth = texture.width;
            atlasHeight = texture.height;
            RenderTexture.active = old;
            RenderTexture.ReleaseTemporary(target);
            Object.Destroy(copy);
            if (align == "center" || align == "right" || align == "end")
            {
                var length = Length(text, size);
                x -= length / (align == "center" ? 2f : 1f);
            }
            foreach (var c in text)
            {
                if (!font.GetCharacterInfo(c, out var g, size)) continue;
                for (var row = g.minY; row < g.maxY; row++)
                {
                    var t = (row - g.minY + 0.5f) / (g.maxY - g.minY);
                    for (var col = g.minX; col < g.maxX; col++)
                    {
                        var u = (col - g.minX + 0.5f) / (g.maxX - g.minX);
                        var uv = Vector2.Lerp(Vector2.Lerp(g.uvBottomLeft, g.uvBottomRight, u),
                            Vector2.Lerp(g.uvTopLeft, g.uvTopRight, u), t);
                        var at = Mathf.Clamp((int)(uv.x * atlasWidth), 0, atlasWidth - 1) +
                            Mathf.Clamp((int)(uv.y * atlasHeight), 0, atlasHeight - 1) * atlasWidth;
                        Pixel((int)x + col, (int)y - row, Opacity(ink, atlas[at].a / 255f));
                    }
                }
                x += g.advance;
            }
        }

        private void Polygon(List<Vector2> path, Color32 ink)
        {
            if (path.Count < 3) return;
            var intersections = new List<float>();
            for (var y = 0; y < height; y++)
            {
                intersections.Clear();
                for (var i = 0; i < path.Count; i++)
                {
                    var a = path[i];
                    var b = path[(i + 1) % path.Count];
                    if ((a.y > y) != (b.y > y))
                        intersections.Add(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
                }
                intersections.Sort();
                for (var i = 1; i < intersections.Count; i += 2)
                    Rect(intersections[i - 1], y, intersections[i] - intersections[i - 1], 1, ink);
            }
        }

        private void Rect(float x, float y, float w, float h, Color32 ink, bool clear = false)
        {
            for (var row = Mathf.Max(0, Mathf.FloorToInt(y)); row < Mathf.Min(height, Mathf.CeilToInt(y + h)); row++)
                for (var col = Mathf.Max(0, Mathf.FloorToInt(x)); col < Mathf.Min(width, Mathf.CeilToInt(x + w)); col++)
                    Pixel(col, row, ink, clear);
        }

        private void Pixel(int x, int y, Color32 ink, bool clear = false)
        {
            if (x < 0 || x >= width || y < 0 || y >= height || (!clear && ink.a == 0)) return;
            var at = (height - y - 1) * width + x;
            var background = pixels[at];
            var a = ink.a / 255f;
            var b = background.a / 255f * (1 - a);
            pixels[at] = clear || b == 0 ? ink : new Color32(
                (byte)((ink.r * a + background.r * b) / (a + b)),
                (byte)((ink.g * a + background.g * b) / (a + b)),
                (byte)((ink.b * a + background.b * b) / (a + b)), (byte)((a + b) * 255));
        }

        private static Color32 Opacity(Color32 ink, float opacity)
        {
            ink.a = (byte)(ink.a * Mathf.Clamp01(opacity));
            return ink;
        }

        private static Color32 Ink(string css)
        {
            if (string.IsNullOrEmpty(css) || css == "transparent") return default;
            if (ColorUtility.TryParseHtmlString(css, out var color)) return color;
            var values = Regex.Matches(css, @"[0-9.]+");
            if (values.Count < 3) return Color.black;
            float Number(int i) => float.Parse(values[i].Value, CultureInfo.InvariantCulture);
            return new Color(Number(0) / 255, Number(1) / 255, Number(2) / 255, values.Count == 4 ? Number(3) : 1);
        }
    }
}
