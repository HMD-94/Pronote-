// Pronote envoie des heures « murales » sans fuseau (ex : 08h00) et pawnote les lit dans le
// fuseau du serveur. Les hébergeurs tournent en UTC : sans ce réglage, 08h00 devient 08h00 UTC,
// donc 09h00 affiché en France. On force donc le fuseau de Paris, avant tout autre import.
process.env.TZ = process.env.PRONOTE_TZ || 'Europe/Paris';

export {};
