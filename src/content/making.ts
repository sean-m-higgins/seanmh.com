import type { ImageMetadata } from "astro";
import sideTable from "../assets/images/woodworking/01-side-table.webp";
import shoeRack from "../assets/images/woodworking/02-shoe-rack.webp";
import desk from "../assets/images/woodworking/03-desk.webp";
import coffeeTable from "../assets/images/woodworking/04-coffee-table.webp";
import art01 from "../assets/images/artwork/01.webp";
import art02 from "../assets/images/artwork/02.webp";
import art03 from "../assets/images/artwork/03.webp";
import art04 from "../assets/images/artwork/04.webp";
import art05 from "../assets/images/artwork/05.webp";
import art06 from "../assets/images/artwork/06.webp";
import art07 from "../assets/images/artwork/07.webp";

// Import photographs from ../assets/images/ and set image + a descriptive alt.
// Empty titles intentionally stay neutral until Sean supplies project details.
interface Piece {
  id: string;
  title?: string;
  image?: ImageMetadata;
  alt?: string;
  caption?: string;
}
export const woodworking: Piece[] = [
  {
    id: "wood-01",
    title: "Side table",
    image: sideTable,
    alt: "Dark wooden side-table frame with slatted supports and metal pipe legs, photographed outdoors.",
  },
  {
    id: "wood-02",
    title: "Shoe rack",
    image: shoeRack,
    alt: "Tall wooden shoe rack with open shelves and visible interlocking joints along its uprights.",
  },
  {
    id: "wood-03",
    title: "Desk",
    image: desk,
    alt: "Wooden desk with a broad reddish-brown top, rectangular legs, and dark X-shaped bracing underneath.",
  },
  {
    id: "wood-04",
    title: "Coffee table",
    image: coffeeTable,
    alt: "Wooden coffee table with a glass inset top and a slatted lower shelf, photographed outdoors.",
  },
];
export const artworks: (Piece & { frame: string })[] = [
  {
    id: "art-01",
    frame: "walnut portrait",
    image: art01,
    alt: "Close-up of a canvas banded from deep red down to orange, with a ragged patch of blue in the upper left corner.",
  },
  {
    id: "art-02",
    frame: "oak landscape",
    image: art02,
    alt: "Close-up of loose orange shapes on pale bare canvas, crossed by thin curved plum-coloured lines.",
  },
  {
    id: "art-03",
    frame: "charcoal portrait",
    image: art03,
    alt: "Close-up of a canvas shading from near-black navy through pale blue to feathered white strokes over yellow and sand.",
  },
  {
    id: "art-04",
    frame: "oak square",
    image: art04,
    alt: "Close-up of raw canvas with rows of dark blue bars on the left, dusty rose bars on the right, and two columns of small raised grey tufts between them.",
  },
  {
    id: "art-05",
    frame: "walnut square",
    image: art05,
    alt: "Close-up of a canvas split between a dark field of blue stars and a speckled grey field with looping yellow-green outlines and pink and teal dots.",
  },
  {
    id: "art-06",
    frame: "oak landscape",
    image: art06,
    alt: "Close-up of a densely painted flower field under a blue sky, with daisies, a sunflower, and a red-and-black butterfly.",
  },
  {
    id: "art-07",
    frame: "walnut landscape",
    image: art07,
    alt: "Close-up of fabric rosettes in yellow, green, blue, and red along the edge where a violet-blue field meets brushed green paint.",
  },
];
export const eagle: Piece = { id: "eagle-ramp" };
