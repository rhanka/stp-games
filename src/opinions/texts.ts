/** Every text of the opinions feature, in French and English. Adults are addressed as "vous". */
import { spoken } from '../core/i18n';
import type { OpinionError, TextState } from './client';

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formats a UTC calendar day (`YYYY-MM-DD`) in the given locale, or returns `null` when absent or invalid. */
export function formatUtcDay(day: string | null, locale = 'fr-FR'): string | null {
  if (day === null) return null;
  const match = ISO_DAY_RE.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const instant = new Date(Date.UTC(year, month - 1, date));
  if (
    instant.getUTCFullYear() !== year
    || instant.getUTCMonth() !== month - 1
    || instant.getUTCDate() !== date
  ) {
    return null;
  }
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(instant);
}

export const fr = {
  sectionTitle: 'Avis des joueurs',
  sendButton: 'Envoyer mon avis',
  retry: 'Réessayer',
  close: 'Fermer',
  cancel: 'Annuler',
  back: 'Modifier',
  continue: 'Vérifier avant l’envoi',
  confirmSend: 'Envoyer',
  editAgain: 'Modifier mon avis',
  withdraw: 'Retirer mon avis',
  signIn: 'Se connecter avec Google',
  signOut: 'Se déconnecter',
  stars: (count: number) => `${count} ${count < 2 ? 'étoile' : 'étoiles'} sur 5`,
  average: (avg: string, count: number) => `Moyenne : ${avg} sur 5 (${count} ${count < 2 ? 'avis' : 'avis'})`,
  playersTexts: 'Commentaires publiés',
  checking: 'Vérification en cours…',
  sending: 'Envoi en cours…',
  withdrawing: 'Retrait en cours…',
  redirecting: 'Redirection vers la connexion Google…',
  redirectingLink: 'Continuer vers la connexion',

  // Year of birth question (empty field, no hint of age needed).
  yearTitle: 'Votre année de naissance',
  yearLabel: 'Année de naissance',
  yearSubmit: 'Continuer',
  yearInvalid: (maxYear: number) => `Indiquez une année entre 1900 et ${maxYear}.`,
  yearNotKept: 'Cette année n’est ni enregistrée ni envoyée.',

  // Neutral stop for under-19 (no sign-in offered, no age hint).
  underAgeTitle: 'Avis indisponibles',
  underAgeBody: 'L’envoi d’avis n’est pas disponible ici. Vos jeux continuent.',

  // Other kind returned by me.
  notAllowedTitle: 'Avis indisponibles',
  notAllowedBody: 'Ce compte ne permet pas d’envoyer un avis. Vos jeux continuent.',

  // Sign-in prompt (after returning unauthenticated or retrying).
  signInTitle: 'Connexion requise',
  signInBody: 'Pour envoyer votre avis, connectez-vous avec Google. Votre brouillon reste sur cet appareil.',
  storageRefusedSignIn: 'Cet appareil ne peut pas garder votre brouillon. Copiez votre texte avant de vous connecter.',
  signInAnyway: 'Me connecter quand même',

  // Editor & review.
  editTitle: (game: string) => `Votre avis sur ${game}`,
  starsLegend: 'Combien d’étoiles ?',
  starsMissing: 'Choisissez d’abord de 1 à 5 étoiles.',
  commentLabel: 'Commentaire (facultatif)',
  commentNoPersonal: 'N’écrivez ni nom, ni adresse, ni autre information personnelle.',
  counter: (count: number, most: number) => `${count} ${count < 2 ? 'caractère' : 'caractères'} sur ${most}`,
  full: (most: number) => `Le commentaire a atteint la limite de ${most} caractères.`,
  publicNotice: 'Si votre commentaire est accepté, il sera affiché publiquement sans aucun nom. L’équipe peut le lire avant sa publication.',
  reviewTitle: 'Vérifier votre avis',
  reviewNoComment: 'Aucun commentaire.',
  draftSavedLocal: 'Votre brouillon reste sur cet appareil.',
  draftNotKept: 'Ce navigateur n’a pas pu garder le brouillon : il sera perdu à la fermeture de la page.',
  sendUncertain: 'Nous ne savons pas si votre avis est arrivé.',
  checkAgain: 'Vérifier à nouveau',

  // Sent states.
  sentTitle: 'Avis envoyé',
  textStateLabel: (state: TextState): string => {
    switch (state) {
      case 'received': return 'Commentaire reçu : en attente de lecture.';
      case 'approved': return 'Commentaire approuvé : affiché publiquement sans aucun nom.';
      case 'refused': return 'Commentaire refusé : il n’est pas affiché publiquement.';
    }
  },
  noTextSent: 'Note enregistrée sans commentaire.',

  // Withdrawal & erasure (only shown after HTTP 200).
  backupsLater: (until: string | null): string => {
    const day = formatUtcDay(until, 'fr-FR');
    return day
      ? `Les copies de sauvegarde seront vidées au plus tard le ${day}.`
      : 'Les copies de sauvegarde sont vidées plus tard.';
  },
  withdrawnTitle: 'Avis retiré',
  withdrawnBody: (until: string | null): string => `Votre avis a été retiré. ${fr.backupsLater(until)}`,
  alreadyGone: 'Cet avis n’existait déjà plus.',

  // Silent service & required messages.
  silentTitle: 'Service indisponible',
  silentBody: 'Le service des avis ne répond pas. Vos jeux continuent.',
  realCheckTitle: 'Vérification d’âge requise',
  realCheckBody: "Une vraie vérification d'âge est nécessaire. Elle n'est pas encore disponible.",

  // Errors (closed list).
  errorMessage: (code: OpinionError): string => {
    switch (code) {
      case 'denied': return "Ce jeu n'est pas encore ouvert aux avis. Votre brouillon reste sur cet appareil.";
      case 'adult_required': return "Une vraie vérification d'âge est nécessaire. Elle n'est pas encore disponible.";
      case 'unauthenticated': return 'Votre session a pris fin. Reconnectez-vous pour continuer. Votre brouillon reste sur cet appareil.';
      case 'rate_limited': return 'Trop de demandes. Patientez une minute avant de réessayer. Votre brouillon reste sur cet appareil.';
      case 'invalid_rating': return 'Choisissez une note entière entre 1 et 5 étoiles. Votre brouillon reste sur cet appareil.';
      case 'invalid_text': return 'Ce commentaire n’a pas été accepté (500 caractères maximum). Votre brouillon reste sur cet appareil.';
      case 'invalid_version': return 'La version du jeu n’a pas été reconnue. Votre brouillon reste sur cet appareil.';
      case 'invalid_target': return 'La demande n’a pas été acceptée. Votre brouillon reste sur cet appareil.';
      case 'invalid_cursor': return 'La suite des commentaires n’est plus valide. Rechargez la liste.';
      case 'text_not_allowed': return 'L’envoi de commentaire n’est pas autorisé pour le moment. Votre brouillon reste sur cet appareil.';
      case 'forbidden': return 'Action refusée. Votre brouillon reste sur cet appareil.';
      case 'origin_mismatch': return 'L’envoi a été refusé depuis cette adresse. Votre brouillon reste sur cet appareil.';
      case 'not_found': return 'Cet avis n’est plus présent.';
      case 'invalid_content_type': return 'Format refusé par le service. Votre brouillon reste sur cet appareil.';
      case 'internal':
      case 'no_answer':
        return 'Le service des avis ne répond pas. Vos jeux continuent.';
    }
  },

  // My opinions screen.
  myTitle: 'Mes avis',
  myEmpty: 'Vous n’avez encore envoyé aucun avis.',
  listUnavailable: 'La liste de vos avis n’est pas disponible pour le moment. Vous pouvez exporter ou effacer vos données.',
  myGameLabel: (game: string) => `Jeu : ${game}`,
  myUpdated: (date: string) => `Mis à jour le ${date}`,
  myVersion: (version: string) => `Version ${version}`,
  exportButton: 'Exporter mes données',
  exportReady: 'Export prêt.',
  exportDownload: 'Télécharger le fichier JSON',
  exportError: 'Impossible d’exporter vos données pour le moment.',
  eraseButton: 'Effacer mes données',
  eraseConfirmTitle: 'Confirmer l’effacement',
  eraseConfirmBody: 'Vos avis envoyés et votre confirmation d’âge seront effacés, et ce navigateur sera déconnecté. Votre compte Google reste intact.',
  eraseConfirmAction: 'Confirmer l’effacement',
  erasedTitle: 'Effacé',
  erasedBody: (until: string | null): string => `Effacé. ${fr.backupsLater(until)}`,
  eraseError: 'Les données n’ont pas été effacées. Réessayez plus tard.',
  signedOutTitle: 'Vous êtes déconnecté',
  signedOutBody: 'Vous êtes déconnecté.',
  alreadySignedOutTitle: "Vous n'étiez plus connecté",
  alreadySignedOutBody: "Vous n'étiez plus connecté.",
  stillSignedIn: 'Vous êtes toujours connecté. La déconnexion n’a pas abouti.',
  manageLink: 'Gérer mes avis',
  allMyOpinions: 'Tous mes avis',
  backToPanel: 'Retour',
};

export type OpinionsTexts = typeof fr;

export const en: OpinionsTexts = {
  sectionTitle: 'Player opinions',
  sendButton: 'Send my opinion',
  retry: 'Try again',
  close: 'Close',
  cancel: 'Cancel',
  back: 'Edit',
  continue: 'Review before sending',
  confirmSend: 'Send',
  editAgain: 'Edit my opinion',
  withdraw: 'Withdraw my opinion',
  signIn: 'Sign in with Google',
  signOut: 'Sign out',
  stars: (count) => `${count} ${count === 1 ? 'star' : 'stars'} out of 5`,
  average: (avg, count) => `Average: ${avg} out of 5 (${count} ${count === 1 ? 'opinion' : 'opinions'})`,
  playersTexts: 'Published comments',
  checking: 'Checking…',
  sending: 'Sending…',
  withdrawing: 'Withdrawing…',
  redirecting: 'Redirecting to Google sign-in…',
  redirectingLink: 'Continue to sign-in',

  yearTitle: 'Your year of birth',
  yearLabel: 'Year of birth',
  yearSubmit: 'Continue',
  yearInvalid: (maxYear) => `Enter a year between 1900 and ${maxYear}.`,
  yearNotKept: 'This year is neither kept nor sent.',

  underAgeTitle: 'Opinions unavailable',
  underAgeBody: 'Sending opinions is not available here. Your games continue.',

  notAllowedTitle: 'Opinions unavailable',
  notAllowedBody: 'This account cannot send opinions. Your games continue.',

  signInTitle: 'Sign-in required',
  signInBody: 'To send your opinion, sign in with Google. Your draft stays on this device.',
  storageRefusedSignIn: 'This device cannot keep your draft. Copy your text before signing in.',
  signInAnyway: 'Sign in anyway',

  editTitle: (game) => `Your opinion on ${game}`,
  starsLegend: 'How many stars?',
  starsMissing: 'First choose from 1 to 5 stars.',
  commentLabel: 'Comment (optional)',
  commentNoPersonal: 'Do not write a name, an address or any other personal information.',
  counter: (count, most) => `${count} of ${most} characters`,
  full: (most) => `The comment has reached the limit of ${most} characters.`,
  publicNotice: 'If your comment is approved, it will be shown publicly without any name. The team may read it before publication.',
  reviewTitle: 'Review your opinion',
  reviewNoComment: 'No comment.',
  draftSavedLocal: 'Your draft stays on this device.',
  draftNotKept: 'This browser could not keep the draft: it will be lost when the page is closed.',
  sendUncertain: 'We do not know whether your opinion arrived.',
  checkAgain: 'Check again',

  sentTitle: 'Opinion sent',
  textStateLabel: (state) => {
    switch (state) {
      case 'received': return 'Comment received: waiting to be read.';
      case 'approved': return 'Comment approved: shown publicly without any name.';
      case 'refused': return 'Comment refused: it is not shown publicly.';
    }
  },
  noTextSent: 'Rating saved without a comment.',

  backupsLater: (until) => {
    const day = formatUtcDay(until, 'en-GB');
    return day
      ? `Backup copies will be emptied no later than ${day}.`
      : 'Backup copies are emptied later.';
  },
  withdrawnTitle: 'Opinion withdrawn',
  withdrawnBody: (until) => `Your opinion has been withdrawn. ${en.backupsLater(until)}`,
  alreadyGone: 'This opinion was already gone.',

  silentTitle: 'Service unavailable',
  silentBody: 'The opinions service is not responding. Your games continue.',
  realCheckTitle: 'Age verification required',
  realCheckBody: 'A real age verification is required. It is not available yet.',

  errorMessage: (code) => {
    switch (code) {
      case 'denied': return 'This game is not open for opinions yet. Your draft stays on this device.';
      case 'adult_required': return 'A real age verification is required. It is not available yet.';
      case 'unauthenticated': return 'Your session ended. Sign in again to continue. Your draft stays on this device.';
      case 'rate_limited': return 'Too many requests. Wait a minute before trying again. Your draft stays on this device.';
      case 'invalid_rating': return 'Choose a whole rating between 1 and 5 stars. Your draft stays on this device.';
      case 'invalid_text': return 'This comment was not accepted (500 characters at most). Your draft stays on this device.';
      case 'invalid_version': return 'The game version was not recognized. Your draft stays on this device.';
      case 'invalid_target': return 'The request was not accepted. Your draft stays on this device.';
      case 'invalid_cursor': return 'The next page of comments is no longer valid. Reload the list.';
      case 'text_not_allowed': return 'Sending comments is not allowed right now. Your draft stays on this device.';
      case 'forbidden': return 'Action refused. Your draft stays on this device.';
      case 'origin_mismatch': return 'The request was refused from this address. Your draft stays on this device.';
      case 'not_found': return 'This opinion is no longer present.';
      case 'invalid_content_type': return 'Format refused by the service. Your draft stays on this device.';
      case 'internal':
      case 'no_answer':
        return 'The opinions service is not responding. Your games continue.';
    }
  },

  myTitle: 'My opinions',
  myEmpty: 'You have not sent any opinion yet.',
  listUnavailable: 'Your list of opinions is not available right now. You can still export or erase your data.',
  myGameLabel: (game) => `Game: ${game}`,
  myUpdated: (date) => `Updated on ${date}`,
  myVersion: (version) => `Version ${version}`,
  exportButton: 'Export my data',
  exportReady: 'Export ready.',
  exportDownload: 'Download JSON file',
  exportError: 'Could not export your data right now.',
  eraseButton: 'Erase my data',
  eraseConfirmTitle: 'Confirm erasure',
  eraseConfirmBody: 'Your sent opinions and age confirmation will be erased, and this browser will be signed out. Your Google account stays untouched.',
  eraseConfirmAction: 'Confirm erasure',
  erasedTitle: 'Erased',
  erasedBody: (until) => `Erased. ${en.backupsLater(until)}`,
  eraseError: 'Your data was not erased. Try again later.',
  signedOutTitle: 'You are signed out',
  signedOutBody: 'You are signed out.',
  alreadySignedOutTitle: 'You were no longer signed in',
  alreadySignedOutBody: 'You were no longer signed in.',
  stillSignedIn: 'You are still signed in. Sign-out did not succeed.',
  manageLink: 'Manage my opinions',
  allMyOpinions: 'All my opinions',
  backToPanel: 'Back',
};

export const texts = spoken({ fr, en });
