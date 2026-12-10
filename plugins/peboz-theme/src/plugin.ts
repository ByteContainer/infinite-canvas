import { contribute, definePlugin } from "@infinite-canvas/plugin-sdk";
import { themes } from "@infinite-canvas/plugin-sdk/builtin";
import { pebozDark, pebozLight } from "./themes/palettes";
import "./styles/peboz-theme.css";

export default definePlugin({
    contributions: [
        contribute(themes, { id: pebozLight.id, value: pebozLight }),
        contribute(themes, { id: pebozDark.id, value: pebozDark }),
    ],
});
