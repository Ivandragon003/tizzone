// Tutto inventato: nomi, prezzi e pesi si cambiano qui.
export const TAGLI = {
  tomahawk: { foto: ['tomahawk', 'tomahawk-v'], fuoco: [[.62, .5], [.5, .5]], nome: 'Tomahawk', peso: 1.2, kg: 58, persone: '2–3 persone', cottura: 54, testo: 'Costata con l’osso intero, lungo trenta centimetri. Il grasso attorno all’occhio si scioglie per primo e bagna la carne.', minuti: 24 },
  fiorentina: { foto: ['fiorentina', 'fiorentina-v'], fuoco: [[.55, .5], [.5, .55]], nome: 'Fiorentina', peso: 1.1, kg: 62, persone: '2–3 persone', cottura: 50, testo: 'Da una parte dell’osso c’è il controfiletto, dall’altra il filetto. Resta in piedi sull’osso gli ultimi minuti.', minuti: 20 },
  picanha: { foto: ['picanha', 'picanha'], fuoco: [[.5, .5], [.5, .5]], nome: 'Picanha', peso: .9, kg: 42, persone: '2 persone', cottura: 56, testo: 'Il grasso sta tutto da un lato e va giù per primo. Arriva a tavola tagliata a fette spesse, contro fibra.', minuti: 28 },
  costine: { foto: ['costine', 'costine'], fuoco: [[.5, .55], [.45, .55]], nome: 'Costine', peso: .8, kg: 26, persone: '2 persone', cottura: 88, testo: 'Di maiale, quattro ore lontano dalla fiamma e dieci minuti sopra. Si laccano alla fine con miele e aceto.', minuti: 250 },
};
export const COTTURE = [ // fino a questa temperatura al cuore
  { t: 47, nome: 'Blu', testo: 'Crosta fuori, cuore appena tiepido. Va bene per i tagli magri, meno per quelli grassi.' },
  { t: 52, nome: 'Al sangue', testo: 'Cuore rosso e caldo. È come serviamo la fiorentina, se non chiedi altro.' },
  { t: 57, nome: 'Media al sangue', testo: 'Rosa carico, grasso già morbido. La nostra scelta per il tomahawk.' },
  { t: 63, nome: 'Media', testo: 'Rosa chiaro al centro. Buona per la picanha.' },
  { t: 99, nome: 'Ben cotta', testo: 'Niente rosa. Si può fare: scegliamo un pezzo più grasso, così resta morbido.' },
];
export const CARTA = [
  ['Prima', [['Midollo alla brace', 'Pane tostato, prezzemolo', 9], ['Tartare al coltello', 'Senape, capperi, tuorlo', 13], ['Provola nella foglia di limone', 'Un minuto sul ferro', 8]]],
  ['Accanto', [['Patate sotto la cenere', 'Burro, sale grosso', 6], ['Cipolla bruciata', 'Tre ore nella brace', 5], ['Verza alla griglia', 'Acciuga e limone', 7], ['Insalata amara', 'Puntarelle, aceto', 6]]],
  ['Dopo', [['Ananas allo spiedo', 'Rum e pepe', 7], ['Crema bruciata', 'Caramellata con il tizzone', 7]]],
];
export const CHIUSO = 2; // martedì
