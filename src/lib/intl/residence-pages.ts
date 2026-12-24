import { placeOf } from "@/lib/residences";
import type { Apartment } from "@/types";
import type { Lang } from "./config";

/*
 * The residence (building) pages: /en/residences/<slug>, /fr/residences/<slug>.
 * Only buildings with an apartment of our own, or with enough weekly
 * apartments for a page worth reading (at least 8 in the list on 25.12.2026).
 *
 * Where the facts come from:
 *  - what is around a building and how you reach the pistes: the location lines
 *    of the listings on this site (lib/apartment-location splitLocation);
 *  - `district`: where the resort's booking agency files the building's
 *    listings (booking.valthorens.com, read 25.12.2026). Its six districts
 *    differ from the quarter names of the listings (Dôme de Polset: Péclet in
 *    the listings, Slalom there), so the pages name both;
 *  - car parks: booking.valthorens.com/parking.html, as in the where-to-stay guide;
 *  - our own apartments are ski-in/ski-out and have no Wi-Fi: Idan. No metres for them.
 * Plain data without network code; French has U+00A0 where it needs one (nb()).
 */

export type District = "Grande Rue" | "Slalom" | "Soleil";
type Copy = {
  /** ends the sentence "Les Névés is …" */
  where: string;
  /** what is around it, one fact a line */
  near: string[];
  ski: string;
  /** quiet or lively, and who it suits */
  mood: string;
};
export type ResidenceInfo = {
  slug: string;
  /** the name placeOf returns */
  key: string;
  /** the name on the page, when it differs */
  label?: string;
  districts: District[];
  /** a page on booking.valthorens.com that shows the district */
  source: string;
  guides: string[];
  en: Copy;
  fr: Copy;
};

const B = "https://booking.valthorens.com";

/** French spacing: a no-break space before : ; ? ! € % and inside « » */
export const nb = (s: string) => s.replace(/ ([:;?!€%»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

export const RESIDENCES: ResidenceInfo[] = [
  {
    slug: "les-neves", key: "Les Névés", districts: ["Grande Rue"], source: `${B}/grande-rue-district-lively-area/studio-neves-25-m/nev66.html`,
    guides: ["where-to-stay", "apres-ski", "short-break", "apartment-prices", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, on the Péclet side, opposite the Péclet shopping arcade",
      near: ["The Péclet shopping arcade is across the street, with a ski hire shop at its entrance.", "The building stands above bars and clubs."],
      ski: "Our own apartments in Les Névés are ski-in/ski-out.",
      mood: "Lively. The residence stands above bars and clubs, so it suits friends and couples who want to go out on foot. The listings of the weekly apartments say it is not recommended for families; for early nights, look at the quiet Slalom side instead.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, côté Péclet, en face de la galerie marchande de Péclet",
      near: ["La galerie marchande de Péclet est juste en face, avec un magasin de location de skis à l'entrée.", "L'immeuble est au-dessus de bars et de discothèques."],
      ski: "Nos propres appartements aux Névés sont skis aux pieds.",
      mood: "Animée. La résidence est au-dessus de bars et de discothèques : elle convient aux amis et aux couples qui veulent sortir à pied. Les annonces des appartements à la semaine la déconseillent aux familles ; pour des nuits calmes, regardez plutôt côté Slalom.",
    },
  },
  {
    slug: "dome-de-polset", key: "Dôme de Polset", districts: ["Slalom"], source: `${B}/slalom-district/dome-de-polset-303-studio-3-persons-21-m/dp303.html`,
    guides: ["where-to-stay", "short-break", "families", "apartment-prices", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, between Péclet and Slalom",
      near: ["The Péclet shopping centre, restaurants and a lift pass office are close by.", "The medical centre is next to the residence.", "The ESF children's club can be reached on the pistes."],
      ski: "Our own apartments in Dôme de Polset are ski-in/ski-out, and the weekly listings give direct access to the pistes too.",
      mood: "In between. Restaurants and shops are a short walk away in Péclet, while the resort's booking agency files the building under Slalom, which it calls very quiet. It suits couples, friends and small families.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, entre Péclet et Slalom",
      near: ["Le centre commercial de Péclet, des restaurants et une caisse des remontées mécaniques sont tout proches.", "Le centre médical est à côté de la résidence.", "Le club enfants de l'ESF est accessible par les pistes."],
      ski: "Nos propres appartements au Dôme de Polset sont skis aux pieds, et les annonces à la semaine indiquent aussi un accès direct aux pistes.",
      mood: "Entre les deux. Restaurants et commerces sont à quelques minutes à pied, à Péclet, et la centrale de réservation de la station classe l'immeuble dans le quartier Slalom, qu'elle décrit comme très calme. Il convient aux couples, aux amis et aux petites familles.",
    },
  },
  {
    slug: "les-olympiades", key: "Les Olympiades", districts: ["Grande Rue"], source: `${B}/grande-rue-district/les-olympiades-b-722-apartment-3-rooms-7-persons-44-m/fr73655402.html`,
    guides: ["where-to-stay", "apres-ski", "groups", "short-break", "getting-there"],
    en: {
      where: "in the centre of Val Thorens, on the main shopping street",
      near: ["Restaurants, bars, supermarkets and ski hire shops are a few minutes' walk away.", "The Malaysia nightclub is a few steps from the building."],
      ski: "Our own apartments in Les Olympiades are ski-in/ski-out: you leave from the building and ski back to it.",
      mood: "Central and lively. The resort's booking agency describes the Grande Rue district as close to shops and restaurants and lively in the evening. It suits groups of friends and families who want everything on foot.",
    },
    fr: {
      where: "au centre de Val Thorens, dans la rue commerçante principale",
      near: ["Restaurants, bars, supermarchés et magasins de location de skis sont à quelques minutes à pied.", "La discothèque Malaysia est à quelques pas de l'immeuble."],
      ski: "Nos propres appartements aux Olympiades sont skis aux pieds : on part de l'immeuble et on y revient en skiant.",
      mood: "Centrale et animée. La centrale de réservation de la station décrit le quartier Grande Rue comme proche des commerces et des restaurants, et animé le soir. La résidence convient aux groupes d'amis et aux familles qui veulent tout faire à pied.",
    },
  },
  {
    slug: "les-glaciers", key: "Les Glaciers", districts: ["Grande Rue"], source: `${B}/grande-rue-district/studio-glaciers-25-m/glac34.html`,
    guides: ["where-to-stay", "apres-ski", "groups", "short-break", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the Péclet quarter, opposite the Péclet shopping arcade",
      near: ["The Péclet shopping arcade, shops and restaurants are across the street.", "Bars and nightclubs are on the building's own street.", "A supermarket and ski hire shops are close by."],
      ski: "Our own apartment in Les Glaciers is ski-in/ski-out.",
      mood: "Very lively. The apartments are above bars and nightclubs; the resort's booking agency calls it ideal for the nightlife but does not recommend it for families. Choose it for a trip with friends.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier de Péclet, en face de la galerie marchande",
      near: ["La galerie marchande de Péclet, des commerces et des restaurants sont juste en face.", "Bars et discothèques sont au pied de l'immeuble.", "Un supermarché et des magasins de location de skis sont tout proches."],
      ski: "Notre propre appartement aux Glaciers est skis aux pieds.",
      mood: "Très animée. Les appartements sont au-dessus de bars et de discothèques ; la centrale de réservation de la station la juge idéale pour la vie nocturne, mais ne la recommande pas aux familles. À choisir pour un séjour entre amis.",
    },
  },
  {
    slug: "le-serac", key: "Le Sérac", districts: ["Slalom"], source: `${B}/slalom-district/serac-j7-apartment-val-thorens-6-persons-2-gold-snowflakes-41-m/323.html`,
    guides: ["where-to-stay", "families", "groups", "apartment-prices", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the quiet Slalom quarter",
      near: ["The Péclet shopping centre, with shops, restaurants and a lift pass office, is close by.", "The medical centre is below our own apartment.", "There is a ski hire shop nearby."],
      ski: "Our own apartment in Le Sérac is ski-in/ski-out; the weekly listings describe the building as close to the pistes.",
      mood: "Quiet. The resort's booking agency calls Slalom very quiet and close to the ski slopes, and Péclet's shops and restaurants are still within an easy walk. It suits families and groups who want to sleep well.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier calme de Slalom",
      near: ["Le centre commercial de Péclet, avec ses commerces, ses restaurants et une caisse des remontées mécaniques, est tout proche.", "Le centre médical est au-dessous de notre appartement.", "Un magasin de location de skis se trouve à proximité."],
      ski: "Notre propre appartement au Sérac est skis aux pieds ; les annonces à la semaine décrivent l'immeuble comme proche des pistes.",
      mood: "Calme. La centrale de réservation de la station décrit Slalom comme très calme et proche des pistes, et les commerces et restaurants de Péclet restent faciles à rejoindre à pied. La résidence convient aux familles et aux groupes qui veulent bien dormir.",
    },
  },
  {
    slug: "le-joker", key: "Le Joker", districts: ["Grande Rue", "Soleil"], source: `${B}/grande-rue-district/studio-joker-25-m/jok14.html`,
    guides: ["where-to-stay", "short-break", "apartment-prices", "getting-there", "ski-pass"],
    en: {
      where: "at the entrance to Val Thorens, in the Arolles quarter",
      near: ["The bus station, the Caron shopping centre and the sports centre are close by.", "There is a ski hire shop in the Altineige building nearby."],
      ski: "Our own apartment in Le Joker is ski-in/ski-out; the weekly listings describe the pistes as close to the building.",
      mood: "Practical. The bus station, shops and sports centre are close, which helps if you arrive by coach with luggage and skis. It suits couples and small groups.",
    },
    fr: {
      where: "à l'entrée de Val Thorens, dans le quartier des Arolles",
      near: ["La gare routière, le centre commercial Caron et le centre sportif sont tout proches.", "Il y a un magasin de location de skis dans l'immeuble L'Altineige, tout près."],
      ski: "Notre propre appartement au Joker est skis aux pieds ; les annonces à la semaine situent les pistes tout près de l'immeuble.",
      mood: "Pratique. La gare routière, les commerces et le centre sportif sont proches, ce qui aide quand on arrive en car avec bagages et skis. La résidence convient aux couples et aux petits groupes.",
    },
  },
  {
    slug: "trois-vallees", key: "Trois Vallées", label: "Les Trois Vallées", districts: ["Grande Rue"], source: `${B}/grande-rue-district/studio-les-trois-vallees-21-m/tv901.html`,
    guides: ["where-to-stay", "apres-ski", "apartment-prices", "ski-pass", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the Péclet quarter, opposite the Péclet shopping arcade",
      near: ["Restaurants and shops are all around the building.", "A lift pass office is 50 m away.", "Ski hire shops are opposite the building and in the arcade."],
      ski: "The listings put the access to the pistes 50 m from the building, so you walk a few steps with your skis.",
      mood: "In the middle of things. Restaurants, shops and the lift pass office are at the door, so it suits couples and friends who want everything close.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier de Péclet, en face de la galerie marchande",
      near: ["Restaurants et commerces entourent l'immeuble.", "Une caisse des remontées mécaniques se trouve à 50 m.", "Des magasins de location de skis sont en face de l'immeuble et dans la galerie."],
      ski: "Les annonces situent l'accès aux pistes à 50 m de l'immeuble : on marche quelques pas avec ses skis.",
      mood: "Au cœur de l'action. Restaurants, commerces et caisse des remontées sont à la porte : la résidence convient aux couples et aux amis qui veulent tout à côté.",
    },
  },
  {
    slug: "la-reine-blanche", key: "La Reine Blanche", districts: ["Grande Rue", "Soleil"], source: `${B}/grande-rue-district/4-rooms-3-bedrooms-reine-blanche-80-m/reb97.html`,
    guides: ["where-to-stay", "families", "beginners", "apartment-prices", "getting-there"],
    en: {
      where: "at the entrance to Val Thorens, in the Arolles quarter",
      near: ["The sports centre, with its pool and spa, is 200 m away.", "The Caron shopping centre is 200 m away.", "The nearest ski hire shop is about 200 m from the building."],
      ski: "The listings give direct access to the pistes from the residence.",
      mood: "Quiet. The listings describe it as a quiet spot that families like, close to the pool and the shops of the Caron side.",
    },
    fr: {
      where: "à l'entrée de Val Thorens, dans le quartier des Arolles",
      near: ["Le centre sportif, avec piscine et spa, est à 200 m.", "Le centre commercial Caron est à 200 m.", "Le magasin de location de skis le plus proche est à environ 200 m de l'immeuble."],
      ski: "Les annonces indiquent un accès direct aux pistes depuis la résidence.",
      mood: "Calme. Les annonces la décrivent comme un endroit tranquille, apprécié des familles, proche de la piscine et des commerces du côté Caron.",
    },
  },
  {
    slug: "les-temples-du-soleil", key: "Les Temples du Soleil", districts: ["Soleil"], source: `${B}/soleil-district-lively-area/2-rooms-1-bedroom-temples-du-soleil-nazca-temples-du-soleil-28-m/naz4f.html`,
    guides: ["where-to-stay", "families", "ski-lessons", "beginners", "getting-there"],
    en: {
      where: "in the lower part of Val Thorens, in the Soleil quarter",
      near: ["It is a group of buildings, among them Machu, Nazca and Cuzco: check which one your apartment is in.", "Soleil is close to the children's ski areas, the ski lessons and the daycare, according to the resort's booking agency.", "A ski hire shop is about 200 m away."],
      ski: "The listings give direct access to the pistes through the ski lockers.",
      mood: "Made for families. The resort's booking agency calls Soleil ideal for families, at the bottom of the resort and close to the children's ski areas and the lessons.",
    },
    fr: {
      where: "dans la partie basse de Val Thorens, dans le quartier Soleil",
      near: ["C'est un ensemble de plusieurs bâtiments, dont Machu, Nazca et Cuzco : vérifiez dans lequel se trouve votre appartement.", "Soleil est proche des jardins d'enfants, des cours de ski et de la garderie, selon la centrale de réservation de la station.", "Un magasin de location de skis est à environ 200 m."],
      ski: "Les annonces indiquent un accès direct aux pistes par les casiers à skis.",
      mood: "Faite pour les familles. La centrale de réservation de la station juge le quartier Soleil idéal pour les familles, en bas de la station, près des jardins d'enfants et des cours de ski.",
    },
  },
  {
    slug: "la-vanoise", key: "La Vanoise", districts: ["Grande Rue"], source: `${B}/grande-rue-district/vanoise-260-apartment-val-thorens-4-persons-2-silver-snowflakes-26-m/302.html`,
    guides: ["where-to-stay", "apartment-prices", "apres-ski", "ski-pass", "getting-there"],
    en: {
      where: "in the centre of Val Thorens, in the Caron quarter",
      near: ["Shops, restaurants and the resort's services are close by.", "The sports centre is close by.", "A ski hire shop is 100 m away."],
      ski: "The listings give direct access to the pistes from the residence.",
      mood: "Central. Shops, restaurants and the sports centre are a short walk away, and the resort's booking agency describes the Grande Rue district as lively in the evening.",
    },
    fr: {
      where: "au centre de Val Thorens, dans le quartier Caron",
      near: ["Commerces, restaurants et services de la station sont tout proches.", "Le centre sportif est à proximité.", "Un magasin de location de skis est à 100 m."],
      ski: "Les annonces indiquent un accès direct aux pistes depuis la résidence.",
      mood: "Centrale. Commerces, restaurants et centre sportif sont à quelques minutes à pied, et la centrale de réservation de la station décrit le quartier Grande Rue comme animé le soir.",
    },
  },
  {
    slug: "la-roche-blanche", key: "La Roche Blanche", districts: ["Grande Rue"], source: `${B}/grande-rue-district/roche-blanche-81-apartment-val-thorens-4-pers-3-silver-snowflakes-25-m/382.html`,
    guides: ["where-to-stay", "groups", "apres-ski", "apartment-prices", "getting-there"],
    en: {
      where: "in the centre of Val Thorens, next to the square of the lively Caron quarter",
      near: ["Shops, restaurants, the bowling alley and the sports centre with its pool are close by.", "The ski school, tourist office, post office and bank are close by.", "There is a ski hire shop in the Eskival building."],
      ski: "The listings put the pistes 50 m from the building, and several say you can ski back to it.",
      mood: "Central and lively. The Caron square, its restaurants and the bowling alley are next door, so it suits groups and families who want to be in the middle of the village.",
    },
    fr: {
      where: "au centre de Val Thorens, à côté de la place du quartier animé de Caron",
      near: ["Commerces, restaurants, bowling et centre sportif avec piscine sont tout proches.", "L'école de ski, l'office de tourisme, la poste et la banque sont à proximité.", "Il y a un magasin de location de skis dans l'immeuble L'Eskival."],
      ski: "Les annonces situent les pistes à 50 m de l'immeuble, et plusieurs précisent qu'on peut y revenir en skiant.",
      mood: "Centrale et animée. La place Caron, ses restaurants et le bowling sont à côté : la résidence convient aux groupes et aux familles qui veulent être au milieu du village.",
    },
  },
  {
    slug: "olympic", key: "Olympic", districts: ["Slalom"], source: `${B}/slalom-district/2-rooms-1-bedroom-olympic-39-m/ol401.html`,
    guides: ["where-to-stay", "families", "ski-lessons", "apartment-prices", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the quiet Slalom quarter, beside the slalom stadium",
      near: ["The Péclet shopping centre, with a supermarket, shops, bars and restaurants, is less than 200 m away.", "A lift pass office is 150 m away.", "An ESF children's club is at the foot of the building."],
      ski: "The building stands next to the pistes, by the slalom stadium.",
      mood: "Quiet. The resort's booking agency calls Slalom very quiet and close to the ski slopes. With the ESF children's club at the foot of the building, it suits families.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier calme de Slalom, à côté du stade de slalom",
      near: ["Le centre commercial de Péclet, avec supermarché, commerces, bars et restaurants, est à moins de 200 m.", "Une caisse des remontées mécaniques est à 150 m.", "Un club enfants de l'ESF se trouve au pied de l'immeuble."],
      ski: "L'immeuble est au bord des pistes, près du stade de slalom.",
      mood: "Calme. La centrale de réservation de la station décrit Slalom comme très calme et proche des pistes. Avec le club enfants de l'ESF au pied de l'immeuble, la résidence convient aux familles.",
    },
  },
  {
    slug: "eskival", key: "L'Eskival", districts: ["Grande Rue"], source: `${B}/grande-rue-district-lively-area/2-rooms-1-bedroom-l-eskival-35-m/esk105.html`,
    guides: ["where-to-stay", "apres-ski", "groups", "apartment-prices", "getting-there"],
    en: {
      where: "in the centre of Val Thorens, on the Caron square",
      near: ["Shops, restaurants and the resort's services are all around the building.", "There is a ski hire shop on the ground floor."],
      ski: "The listings give direct access to the pistes from the residence.",
      mood: "Central and lively. The resort's booking agency marks this part of Grande Rue as a lively area, so it suits groups and couples who like to have restaurants and bars on the doorstep.",
    },
    fr: {
      where: "au centre de Val Thorens, sur la place Caron",
      near: ["Commerces, restaurants et services de la station entourent l'immeuble.", "Il y a un magasin de location de skis au rez-de-chaussée."],
      ski: "Les annonces indiquent un accès direct aux pistes depuis la résidence.",
      mood: "Centrale et animée. La centrale de réservation de la station signale cette partie de Grande Rue comme un secteur animé : la résidence convient aux groupes et aux couples qui aiment avoir restaurants et bars à la porte.",
    },
  },
  {
    slug: "les-cimes-de-caron", key: "Les Cimes de Caron", districts: ["Grande Rue"], source: `${B}/grande-rue-district/studio-cimes-de-caron-24-m/cc1206.html`,
    guides: ["where-to-stay", "getting-there", "apartment-prices", "families", "ski-pass"],
    en: {
      where: "at the entrance to Val Thorens, in the Arolles quarter",
      near: ["The bus station is close by.", "The Caron shopping and sports centre is close by.", "There are restaurants nearby."],
      ski: "The listings give direct access to the pistes from the ski locker level, and a walk of about 50 m back from the Cairn lift.",
      mood: "Practical. The bus station and the Caron shopping and sports centre are close, so it is a good base if you come without a car.",
    },
    fr: {
      where: "à l'entrée de Val Thorens, dans le quartier des Arolles",
      near: ["La gare routière est toute proche.", "Le centre commercial et sportif Caron est à proximité.", "Il y a des restaurants tout près."],
      ski: "Les annonces indiquent un accès direct aux pistes depuis le niveau des casiers à skis, et un retour à pied d'environ 50 m depuis la télécabine du Cairn.",
      mood: "Pratique. La gare routière et le centre commercial et sportif Caron sont proches : c'est une bonne base si vous venez sans voiture.",
    },
  },
  {
    slug: "le-lac-du-lou", key: "Le Lac du Lou", districts: ["Grande Rue"], source: `${B}/grande-rue-district/2-rooms-1-bedroom-lac-du-lou-35-m/ll307.html`,
    guides: ["where-to-stay", "ski-lessons", "families", "apartment-prices", "getting-there"],
    en: {
      where: "in the centre of Val Thorens, in the Caron quarter",
      near: ["The bowling alley, shops and restaurants are close by.", "The tourist office, post office, bank and ESF ski school are close by.", "A ski hire shop is 50 m away."],
      ski: "The listings give direct access to the pistes through the ski lockers.",
      mood: "Central. Shops, restaurants, the ski school and the tourist office are close by, so it suits families and groups who want to do everything on foot.",
    },
    fr: {
      where: "au centre de Val Thorens, dans le quartier Caron",
      near: ["Le bowling, des commerces et des restaurants sont tout proches.", "L'office de tourisme, la poste, la banque et l'école de ski ESF sont à proximité.", "Un magasin de location de skis est à 50 m."],
      ski: "Les annonces indiquent un accès direct aux pistes par les casiers à skis.",
      mood: "Centrale. Commerces, restaurants, école de ski et office de tourisme sont tout proches : la résidence convient aux familles et aux groupes qui veulent tout faire à pied.",
    },
  },
  {
    slug: "le-schuss", key: "Le Schuss", districts: ["Slalom"], source: `${B}/slalom-district/2-rooms-1-bedroom-le-schuss-35-m/sc212.html`,
    guides: ["where-to-stay", "families", "apartment-prices", "pistes", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the quiet Slalom quarter",
      near: ["The Péclet shopping centre, with shops, restaurants and a lift pass office, is close by.", "A ski hire shop is 150 m away."],
      ski: "The listings put the pistes 50 m from the building; with enough snow you can ski back to it.",
      mood: "Quiet. The resort's booking agency calls Slalom very quiet and close to the ski slopes, and Péclet's shops and restaurants are an easy walk away.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier calme de Slalom",
      near: ["Le centre commercial de Péclet, avec commerces, restaurants et caisse des remontées mécaniques, est tout proche.", "Un magasin de location de skis est à 150 m."],
      ski: "Les annonces situent les pistes à 50 m de l'immeuble ; selon l'enneigement, on peut y revenir en skiant.",
      mood: "Calme. La centrale de réservation de la station décrit Slalom comme très calme et proche des pistes, et les commerces et restaurants de Péclet se rejoignent facilement à pied.",
    },
  },
  {
    slug: "le-roc-de-peclet", key: "Le Roc de Péclet", districts: ["Slalom"], source: `${B}/slalom-district/2-rooms-1-bedroom-roc-de-peclet-48-m/rpb24.html`,
    guides: ["where-to-stay", "families", "groups", "ski-lessons", "getting-there"],
    en: {
      where: "in the upper part of Val Thorens, in the quiet Slalom quarter",
      near: ["The Péclet shopping centre is 200 m away.", "An ESF mini-club, open in the school holidays, is next to the building.", "A ski hire shop is 200 m away."],
      ski: "The listings give direct access to the pistes from the residence.",
      mood: "Quiet. The resort's booking agency calls Slalom very quiet and close to the ski slopes, and the ESF mini-club next door makes it practical for families in the school holidays.",
    },
    fr: {
      where: "dans la partie haute de Val Thorens, dans le quartier calme de Slalom",
      near: ["Le centre commercial de Péclet est à 200 m.", "Un mini-club de l'ESF, ouvert pendant les vacances scolaires, est à côté de l'immeuble.", "Un magasin de location de skis est à 200 m."],
      ski: "Les annonces indiquent un accès direct aux pistes depuis la résidence.",
      mood: "Calme. La centrale de réservation de la station décrit Slalom comme très calme et proche des pistes, et le mini-club de l'ESF juste à côté est pratique pour les familles pendant les vacances scolaires.",
    },
  },
];

export const residenceLabel = (r: ResidenceInfo) => r.label ?? r.key;
export const residenceBySlug = (slug: string) => RESIDENCES.find(r => r.slug === slug);
export const residencePath = (lang: Lang, r: ResidenceInfo) => `/${lang}/residences/${r.slug}`;

/** the building of an apartment, for these pages. Joker 12 is ours and placeOf doesn't know it
 *  (placeOf also fills in transfer orders, so it stays as it is). */
export function residenceKeyOf(a: Pick<Apartment, "name" | "source">): string | null {
  return placeOf(a).residence ?? (a.source !== "la_cime" && /^ג['׳’]וקר/.test(a.name.trim()) ? "Le Joker" : null);
}
export const residenceOf = (a: Pick<Apartment, "name" | "source">): ResidenceInfo | undefined => {
  const key = residenceKeyOf(a);
  return key ? RESIDENCES.find(r => r.key === key) : undefined;
};

/** our own apartments: the name with the door number, and what is inside (from each listing's own text) */
export const OWN_DETAILS: Record<string, { name: string; en: string; fr: string }> = {
  "e2891f74-a91f-4201-b53a-927977077a22": { name: "Névés 154", en: "4th floor, sofa bed in the living room, bunk beds in a sleeping corner, kitchenette with dishwasher, south-west balcony", fr: "4e étage, canapé-lit dans le séjour, lits superposés dans un coin nuit, kitchenette avec lave-vaisselle, balcon sud-ouest" },
  "fadfdb69-650f-4961-96ee-5b46c626e694": { name: "Névés 93", en: "renovated studio, bunk beds by the entrance, sofa that opens into two single beds or a double, shower room, balcony with a mountain view", fr: "studio rénové, lits superposés près de l'entrée, canapé qui s'ouvre en deux lits simples ou un lit double, salle d'eau avec douche, balcon avec vue sur les montagnes" },
  "12f063c0-20f2-4a07-b2dd-442790b92533": { name: "Névés 163", en: "bunk beds, sofa that opens into two single beds or a double, equipped kitchen, balcony with a mountain view", fr: "lits superposés, canapé qui s'ouvre en deux lits simples ou un lit double, cuisine équipée, balcon avec vue sur les montagnes" },
  "3bed3480-cda6-4cbe-8be6-3e61a6ec70b7": { name: "Dôme 113", en: "bunk beds by the entrance, double sofa bed, equipped kitchen, shower room, private balcony with a mountain view", fr: "lits superposés près de l'entrée, canapé-lit double, cuisine équipée, salle d'eau avec douche, balcon privé avec vue sur les montagnes" },
  "f4629157-af20-4787-852c-a9db73429524": { name: "Dôme 302", en: "3rd floor with a lift, sofa that opens into two single beds, bunk beds, kitchenette with dishwasher, bathtub, south-facing balcony", fr: "3e étage avec ascenseur, canapé qui s'ouvre en deux lits simples, lits superposés, kitchenette avec lave-vaisselle, baignoire, balcon plein sud" },
  "cd6987ea-bc5a-4842-bf8e-450aea8e388f": { name: "Dôme 707", en: "fully renovated, bunk beds by the entrance, double sofa bed, equipped kitchen", fr: "entièrement rénové, lits superposés près de l'entrée, canapé-lit double, cuisine équipée" },
  "a767fd03-a083-4a70-87f2-a8417113c4da": { name: "Olympiades 726", en: "separate bedroom with a double bed, sleeping corner with bunk beds, sofa bed in the living room, balcony with a mountain view", fr: "chambre séparée avec lit double, coin nuit avec lits superposés, canapé-lit dans le séjour, balcon avec vue sur les montagnes" },
  "5da19468-db10-4336-a2fa-068a7e86f163": { name: "Olympiades 606", en: "double bed, sofa that opens into a second double bed, equipped kitchen", fr: "lit double, canapé qui s'ouvre en un second lit double, cuisine équipée" },
  "9b4ebae2-0453-42c5-80e5-a4e2e8425d00": { name: "Glaciers 35", en: "equipped kitchen, room for an extra single bed", fr: "cuisine équipée, possibilité d'ajouter un lit simple" },
  "39d46036-cba2-48ee-b0db-087d25788dc7": { name: "Sérac i3", en: "sofa bed and single bed in the living room, sleeping cabin with four bunk places, equipped kitchenette, covered balcony with a dining table", fr: "canapé-lit et lit simple dans le séjour, cabine avec quatre couchages superposés, kitchenette équipée, balcon couvert avec table à manger" },
  "7d9bd2e5-c135-4e22-af0d-7e381a89d7b8": { name: "Joker 12", en: "bright studio on the 1st floor with a lift, double bed and sofa, kitchenette with dishwasher, bathtub, south-facing balcony with a view of the pistes", fr: "studio lumineux au 1er étage avec ascenseur, lit double et canapé, kitchenette avec lave-vaisselle, baignoire, balcon plein sud avec vue sur les pistes" },
};
