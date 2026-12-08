/* Stock déporté chez STEF (classeur « Saisie / Suivi Stock déporté », onglets Tableau de Bord + Referentiel Produits), repris le 08/12/2026.
   Comptage en palettes ; chaque palette est rattachée au produit COÛTANT Hello Harel (produit fabriqué surgelé, prix de revient), jamais au produit de vente.
   Même format que PF_LIGNES : [id ligne, rubrique, libellé, unité comptée, -, stock mini, seuil, id produit HH, pièces par palette, caractéristiques].
   Hello Harel range ce stock dans « CF négative » avec le reste : le brouillon d'inventaire additionne congélateur + STEF par produit. */
const PF_STEF_AT = "2026-12-08";
const PF_STEF = [
  [280101, "Stock déporté STEF", "Palette flan vanille 0,900 kg — Atelier Papilles (P/PAPFLAN900V)", "palettes", null, 0, 0, 1240, 576, "S/flanAPvB900D160H50 · 96 cartons × 6 = 576 flans"],
  [280102, "Stock déporté STEF", "Palette flan vanille 0,900 kg — BDM (P/FLAN900V)", "palettes", null, 0, 0, 882, 576, "S/flanSvB900D160H50 · 96 cartons × 6 = 576 flans"],
  [280103, "Stock déporté STEF", "Palette fondant chocolat lacté 0,120 kg — Matsuri (P/FDNT120)", "palettes", null, 0, 0, 633, 3840, "S/fdntLB120woodbox · 64 cartons = 3 840 fondants"],
  [280104, "Stock déporté STEF", "Palette fondant chocolat lacté 0,110 kg — BDM (P/FDNT110)", "palettes", null, 0, 0, 641, 3072, "S/fdntLN110D89H37 · 96 cartons = 3 072 fondants"],
  [280105, "Stock déporté STEF", "Palette fondant Nordia 0,480 kg — BDM (P/FDNT480)", "palettes", null, 0, 0, 629, 768, "S/fdntLN480SD170H35 · 96 cartons × 8 = 768 fondants"],
];
