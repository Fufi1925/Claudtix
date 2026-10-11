import type { CloudyOutfit } from "@/lib/cloudy-accessories";

/** Artwork uses the face's 120×90 coordinates. The eye line stays clear. */
export function CloudyClothingArt({
  outfit,
  layer = "front",
}: {
  outfit: CloudyOutfit;
  layer?: "front" | "back";
}) {
  if (layer === "back") {
    switch (outfit) {
      case "cape":
        return (
          <g className="cloudy-outfit-cape">
            <path
              d="M27 61Q9 64 10 85l24-7h56l24 7q1-21-17-24Z"
              fill="#c58ee3"
              stroke="#9670bd"
              strokeWidth="1.3"
            />
            <path d="m19 76 10-7m68 0 10 7" stroke="#e6baff" strokeWidth="2" />
          </g>
        );
      case "hoodie":
        return (
          <path
            d="M20 65Q9 47 25 33q9-5 15 0h39q13-5 20 3 15 16 6 30Z"
            fill="#a6bdf5"
            stroke="#758aca"
            strokeWidth="1.5"
          />
        );
      case "astronaut":
        return (
          <path
            d="M18 66h-9V49q0-5 6-5h8m77 21h11V49q0-5-6-5h-5"
            fill="#e9eaf7"
            stroke="#aaaac8"
            strokeWidth="2"
          />
        );
      default:
        return null;
    }
  }

  switch (outfit) {
    case "scarf":
      return (
        <g>
          <path
            d="M22 67q39 12 78 0v7q-39 12-78 0Z"
            fill="#efa9b6"
            stroke="#d28499"
            strokeWidth="1.2"
          />
          <path
            d="M35 74h11v13H35Z"
            fill="#efa9b6"
            stroke="#d28499"
            strokeWidth="1.2"
          />
          <path
            d="M37 74v11m6-11v11m-20-14q38 12 75 0"
            stroke="#fbd8de"
            strokeWidth="2"
          />
          <path
            d="M35 87v2.4m4-2.4v2.4m4-2.4v2.4m3-2.4v2.4"
            stroke="#d28499"
            strokeWidth="1.2"
          />
        </g>
      );
    case "sweater":
      return (
        <g>
          <path
            d="M21 68q40 13 81 0l-4 10H28Z"
            fill="#bad6ba"
            stroke="#88ad92"
            strokeWidth="1.2"
          />
          <path
            d="M28 75h70m-63-5v6m7-4v4m38-4v4m7-6v6"
            stroke="#86ab8f"
            strokeWidth="1.5"
          />
          <path d="m61 68 2 3 4 1-3 2v4l-3-2-3 2v-4l-3-2 4-1Z" fill="#fff0b1" />
        </g>
      );
    case "hoodie":
      return (
        <g>
          <path
            d="M19 67q42 13 85 0l-6 11H27Z"
            fill="#a6bdf5"
            stroke="#758aca"
            strokeWidth="1.2"
          />
          <path
            d="M49 66v8m25-8v8"
            stroke="#ecf0ff"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M51 74h22l-3 4H54Z"
            fill="#91a8e3"
            stroke="#758aca"
            strokeWidth="1"
          />
        </g>
      );
    case "raincoat":
      return (
        <g>
          <path
            d="M17 65q18 4 27 4l17 8 18-8 26-4-7 14H27Z"
            fill="#f5d177"
            stroke="#d2ab53"
            strokeWidth="1.2"
          />
          <path d="m44 68 5 9 12-4 12 4 6-9" stroke="#fff0bb" strokeWidth="2" />
          <path d="M61 73v6" stroke="#b18b46" strokeWidth="1.2" />
          <circle cx="61" cy="76" r="1.3" fill="#9b8659" />
          <path d="m30 74 10 2m45 0 9-2" stroke="#d2ab53" strokeWidth="1.4" />
        </g>
      );
    case "cape":
      return (
        <g>
          <path
            d="M32 66q29 12 58 0"
            stroke="#d2a4ed"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle
            cx="61"
            cy="73"
            r="5"
            fill="#ffde91"
            stroke="#bb9657"
            strokeWidth="1"
          />
          <path d="m61 69 2 3-2 4-2-4Z" fill="#fff6d8" />
        </g>
      );
    case "overalls":
      return (
        <g>
          <path
            d="M30 65h9l4 8h37l5-8h9l-1 14H31Z"
            fill="#91b9dc"
            stroke="#6493be"
            strokeWidth="1.2"
          />
          <path
            d="M46 68h31v10H46Z"
            fill="#91b9dc"
            stroke="#6493be"
            strokeWidth="1.2"
          />
          <path
            d="M55 72h13v6H55Z"
            fill="#b8d3eb"
            stroke="#6493be"
            strokeWidth="1"
          />
          <circle cx="49" cy="70" r="1.5" fill="#ffe5a3" />
          <circle cx="74" cy="70" r="1.5" fill="#ffe5a3" />
        </g>
      );
    case "sailor":
      return (
        <g>
          <path
            d="m26 64 22 4 13 9 14-9 22-4-9 13-14-4-13 8-13-8-14 4Z"
            fill="#a6c8f0"
            stroke="#698db9"
            strokeWidth="1.2"
          />
          <path
            d="m31 67 5 7 12-4m31 0 7 4 6-7"
            stroke="#f6faff"
            strokeWidth="2"
          />
          <path
            d="m61 72-4 8 4 4 4-4Z"
            fill="#edacb6"
            stroke="#bc8294"
            strokeWidth="1"
          />
        </g>
      );
    case "vest":
      return (
        <g>
          <path
            d="m26 64 18 5 11 10H30Zm70 0-17 5-11 10h25Z"
            fill="#c2bf94"
            stroke="#96946b"
            strokeWidth="1.2"
          />
          <path
            d="m31 70 10 3-1 4-10-2Zm60 0-10 3 1 4 10-2Z"
            fill="#dedaaf"
            stroke="#96946b"
            strokeWidth="1"
          />
          <path d="m43 69 8 9m27-9-8 9" stroke="#eee8c6" strokeWidth="2" />
        </g>
      );
    case "poncho":
      return (
        <g>
          <path
            d="m22 66 39 5 39-5 5 15H17Z"
            fill="#dac0ef"
            stroke="#ac8ac8"
            strokeWidth="1.2"
          />
          <path
            d="m22 75 9-4 9 5 10-4 11 6 11-6 11 4 9-5 10 4"
            stroke="#9f83c7"
            strokeWidth="2.2"
          />
          <path
            d="M22 81v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3m8-3v3"
            stroke="#bba0d5"
            strokeWidth="1.3"
          />
        </g>
      );
    case "astronaut":
      return (
        <g>
          <path
            d="M19 66q42 15 85 0l-6 13H27Z"
            fill="#e9eaf7"
            stroke="#aaaac8"
            strokeWidth="1.3"
          />
          <path d="M21 68q40 16 81 0" stroke="#a0aed3" strokeWidth="3" />
          <rect
            x="51"
            y="70"
            width="22"
            height="9"
            rx="2"
            fill="#bec8e7"
            stroke="#929dc0"
            strokeWidth="1"
          />
          <rect x="54" y="72" width="8" height="4" rx="1" fill="#edf6fc" />
          <circle cx="67" cy="73" r="1.2" fill="#eb9daf" />
          <circle cx="67" cy="76" r="1.2" fill="#86c0b1" />
        </g>
      );
    case "apron":
      return (
        <g>
          <path
            d="m41 65 5 1 3 6h25l3-6 5-1-2 14H43Z"
            fill="#f8e7d3"
            stroke="#d5bca5"
            strokeWidth="1.2"
          />
          <path
            d="M50 68h24v11H50Z"
            fill="#f8e7d3"
            stroke="#d5bca5"
            strokeWidth="1.2"
          />
          <path
            d="M55 74h14v4H55Z"
            fill="#f0c2bb"
            stroke="#d29e98"
            strokeWidth="1"
          />
          <path d="M56 71h12" stroke="#fffaf2" strokeWidth="2" />
        </g>
      );
    case "rainbow":
      return (
        <g fill="none" strokeWidth="2.8">
          <path d="M19 67q42 16 86 0" stroke="#efa6b3" />
          <path d="M22 70q40 16 81 0" stroke="#f4cb83" />
          <path d="M26 73q36 14 74 0" stroke="#a4ccaf" />
          <path d="M30 76q32 11 65 0" stroke="#a6c1e7" />
          <path d="M34 79q28 8 57 0" stroke="#c6aae7" />
        </g>
      );
    default:
      return null;
  }
}
