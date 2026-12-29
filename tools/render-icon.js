// Draws the Veno icon with the extension's own code: gjs -m tools/render-icon.js out.png
import Cairo from 'cairo';
import {Slime} from '../gnome-extension/veno@venoslime/sim.js';
import {drawSlime, SIZE} from '../gnome-extension/veno@venoslime/draw.js';
let seed = 7;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const s = new Slime(0, 0, rand), px = 1024, zoom = px / 330;
s.phase = 1.2;
const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, px, px), cr = new Cairo.Context(surface);
cr.translate(px / 2, px / 2); cr.scale(zoom, zoom); cr.translate(-SIZE / 2, -SIZE / 2);
drawSlime(cr, s);
cr.$dispose();
surface.writeToPNG(ARGV[0]);
