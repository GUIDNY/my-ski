/*
 * Where some of the buildings are, for the map on the apartment page.
 *
 * Each point is the building's own object in OpenStreetMap (an apartment
 * building), found by name in a public Nominatim search limited to Val Thorens
 * on 30.11.2026. Only an article, an accent, spacing or the word "Chalet" may
 * differ. No entry, so no pin, when no such building was found (Le Diamant, Le
 * Zénith…), when it has several (Le Sérac 1/2, Roc de Péclet 1/2, Les Temples du
 * Soleil, Chalet Les Balcons, Rosael), or when the only match is something else
 * (the hotel Les Trois Vallées, the Péclet shopping gallery). Those pages show a
 * map search link. Never put a guessed point or the resort centre here.
 * Keys are the names `placeOf` returns.
 *
 * ODbL data © OpenStreetMap contributors, openstreetmap.org/copyright
 */
export type ResidenceSpot = { lat: number; lon: number; osm: string };

export const RESIDENCE_SPOTS: Record<string, ResidenceSpot> = {
  "La Reine Blanche":     { lat: 45.297737, lon: 6.577535, osm: "way/46851983" },
  "La Roche Blanche":     { lat: 45.298968, lon: 6.582028, osm: "way/46791639" },
  "La Vanoise":           { lat: 45.298294, lon: 6.581346, osm: "way/46791726" },
  "Olympic":              { lat: 45.295095, lon: 6.585896, osm: "way/46277424" }, // OSM name "L'Olympic"
  "L'Eskival":            { lat: 45.298402, lon: 6.582248, osm: "way/46263617" }, // OSM name "l'Eskival"
  "Les Névés":            { lat: 45.297578, lon: 6.585094, osm: "way/46277272" },
  "Les Cimes de Caron":   { lat: 45.298051, lon: 6.578444, osm: "way/46851870" },
  "Le Joker":             { lat: 45.297474, lon: 6.578726, osm: "way/46851649" },
  "Le Schuss":            { lat: 45.295524, lon: 6.585314, osm: "way/46277444" },
  "Dôme de Polset":       { lat: 45.296281, lon: 6.584841, osm: "way/46336969" }, // OSM name "Le Dôme de Polset"
  "Chalet Mouflon":       { lat: 45.300073, lon: 6.580987, osm: "way/46795800" },
  "Altineige":            { lat: 45.298453, lon: 6.579461, osm: "way/38088938" }, // OSM name "L'Altineige"
  "L'Orsière":            { lat: 45.297132, lon: 6.583151, osm: "way/46267239" },
  "Chalet Chamois":       { lat: 45.300052, lon: 6.580040, osm: "way/46796253" }, // OSM name "Chalet le Chamois"
  "Les Eterlous":         { lat: 45.298408, lon: 6.583909, osm: "way/46739708" }, // OSM name "Les Éterlous"
  "Le Lac Blanc":         { lat: 45.297475, lon: 6.584220, osm: "way/46267139" },
  "Arcelle":              { lat: 45.298231, lon: 6.580106, osm: "way/409041491" }, // OSM name "L'Arcelle"
  "Silveralp":            { lat: 45.296903, lon: 6.579591, osm: "way/38089275" }, // OSM name "Le Silveralp"
  "Les Olympiades":       { lat: 45.298329, lon: 6.580658, osm: "way/38088847" },
  "Chalet Séquoia":       { lat: 45.297970, lon: 6.584372, osm: "way/46266793" }, // OSM name "Chalet le Séquoïa"
  "Cristallo":            { lat: 45.295800, lon: 6.584734, osm: "way/46336820" }, // OSM name "Chalet le Cristallo"
  "Les Glaciers":         { lat: 45.297061, lon: 6.585409, osm: "way/46277407" },
  "Chalet Bouquetin":     { lat: 45.299896, lon: 6.581236, osm: "way/46795233" }, // OSM name "Chalet le Bouquetin"
  "Alaska":               { lat: 45.300191, lon: 6.580627, osm: "way/46795798" }, // OSM name "Chalet Alaska"
  "Le Lac du Lou":        { lat: 45.298870, lon: 6.583320, osm: "way/46740252" },
  "Beausoleil":           { lat: 45.297589, lon: 6.578189, osm: "way/46851670" }, // OSM name "Le Beau Soleil"
};

// the Val Thorens village, with room to spare: every point above must sit inside
export const VAL_THORENS_BOUNDS = { south: 45.285, north: 45.31, west: 6.565, east: 6.6 };

export const spotOf = (residence: string | null | undefined): ResidenceSpot | null =>
  (residence && RESIDENCE_SPOTS[residence]) || null;

/** keyless OpenStreetMap embed around the point; small enough that a phone-width map opens on the streets around it */
export function osmEmbedUrl({ lat, lon }: ResidenceSpot) {
  const dx = 0.0025, dy = 0.0012;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${lon - dx}%2C${lat - dy}%2C${lon + dx}%2C${lat + dy}&layer=mapnik&marker=${lat}%2C${lon}`;
}
export const googleMapsPointUrl = ({ lat, lon }: ResidenceSpot) => `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lon}`;
/** a plain search for the building: not a pin, and labelled as a search on the page */
export const googleMapsSearchUrl = (residence: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${residence} Val Thorens`)}`;
