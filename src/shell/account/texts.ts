/** Every text of the online account and opinions, in French and in English. texts.test.ts compares both. */
import { spoken } from '../../core/i18n';

export type ErrorCode =
  | 'invalid_target'
  | 'invalid_rating'
  | 'invalid_text'
  | 'invalid_version'
  | 'invalid_cursor'
  | 'unauthenticated'
  | 'adult_required'
  | 'adult_verification_required'
  | 'denied'
  | 'text_not_allowed'
  | 'forbidden'
  | 'origin_mismatch'
  | 'not_found'
  | 'invalid_content_type'
  | 'rate_limited'
  | 'internal'
  | 'network'
  | 'invalid_response';

export const fr = {
  sectionTitle: 'Avis en ligne',
  sendButton: 'Envoyer mon avis',
  myDataButton: 'Mes données',
  checking: 'Vérification en cours…',
  close: 'Fermer',
  cancel: 'Annuler',
  back: 'Retour',
  retry: 'Réessayer',

  // Public average and texts
  average: (average: string, count: number) =>
    `Moyenne : ${average} sur 5 (${count} ${count < 2 ? 'avis' : 'avis'})`,
  playersTexts: 'Commentaires des joueurs',
  loadMore: 'Afficher plus',
  loadingMore: 'Chargement…',
  restartList: 'Recommencer la liste',

  // Age check (year of birth only, no hint of the required age)
  yearTitle: 'Vérification',
  yearLabel: 'Année de naissance',
  yearNotKept: 'Cette année n’est ni envoyée ni enregistrée.',
  yearSubmit: 'Continuer',
  yearInvalid: (currentYear: number) =>
    `Saisis une année de naissance valide entre 1900 et ${currentYear}.`,

  // Isolated "not old enough" branch
  notOldEnoughTitle: 'Connexion impossible',
  notOldEnoughBody:
    'La connexion n’est pas possible pour l’instant. Tout le reste fonctionne : tu peux continuer à jouer et à garder ta note sur cet appareil.',

  // Non-adult account kind
  notAllowedTitle: 'Avis indisponible',
  notAllowedBody: 'Ce compte ne permet pas d’envoyer un avis sur ce jeu.',

  // Sign-in redirect
  signInTitle: 'Connexion',
  signInBody: 'Pour envoyer ton avis, connecte-toi avec Google. Ton brouillon reste sur cet appareil pendant la connexion.',
  signIn: 'Se connecter',
  signInStorageRefused:
    'Ce navigateur ne peut pas garder ton brouillon pendant la connexion. Tu peux continuer quand même ou annuler.',
  signInAnyway: 'Se connecter quand même',
  redirecting: 'Redirection vers la page de connexion…',
  redirectingLink: 'Ouvrir la page de connexion',

  // Editor & review
  editTitle: (game: string) => `Mon avis sur ${game}`,
  starsMissing: 'Choisis d’abord de 1 à 5 étoiles.',
  commentLabel: 'Commentaire (facultatif)',
  commentPersonal: 'N’écris pas de nom, d’adresse ni d’autre information personnelle.',
  counter: (count: number, most: number) => `${count} ${count < 2 ? 'caractère' : 'caractères'} sur ${most}`,
  full: (most: number) => `Le commentaire a atteint la limite de ${most} caractères.`,
  publicNotice:
    'Un commentaire peut devenir public après lecture : ne le considère jamais comme privé.',
  draftNotKept: 'Ce navigateur n’a pas pu garder ton brouillon : il sera perdu si tu fermes la page.',
  reviewTitle: 'Vérifier avant d’envoyer',
  reviewNoComment: 'Aucun commentaire.',
  continue: 'Vérifier',
  confirmSend: 'Envoyer cet avis',
  sending: 'Envoi en cours…',

  // Send outcome
  draftSaved: 'Ton brouillon reste sur cet appareil. Rien n’est renvoyé sans ton action.',
  sendUncertain: 'Aucune réponse du service : ton avis a peut-être été enregistré. Vérifie avant de renvoyer.',
  checkAgain: 'Vérifier maintenant',
  sentTitle: 'Avis envoyé',
  matchingOpinionFound: 'Avis correspondant trouvé',
  noTextSent: 'Note envoyée sans commentaire.',
  editAgain: 'Modifier mon avis',
  withdraw: 'Retirer mon avis',
  withdrawing: 'Retrait en cours…',
  withdrawnTitle: 'Avis retiré',
  withdrawnBody: (backupsUntil: string | null) =>
    backupsUntil
      ? `Ton avis est retiré. Les copies de sauvegarde seront vidées le ${backupsUntil}.`
      : 'Ton avis est retiré. Les copies de sauvegarde sont vidées plus tard.',
  alreadyGone: 'Cet avis avait déjà disparu.',

  // Text moderation state
  textStateReceived: 'Commentaire reçu : en attente de lecture.',
  textStateApproved: 'Commentaire approuvé : visible publiquement.',
  textStateRefused: 'Commentaire refusé : non affiché publiquement.',
  textStateUnknown: 'Statut du commentaire indisponible.',

  // My data (export, erase, sign out)
  myDataTitle: 'Mes données',
  myDataLoading: 'Chargement de tes avis…',
  myDataEmpty: 'Tu n’as aucun avis enregistré en ligne.',
  myOpinionsList: 'Mes avis envoyés',
  exportButton: 'Exporter mes données',
  exporting: 'Export en cours…',
  exportTitle: 'Export de mes données',
  exportDate: (date: string) => `Date : ${date}`,
  exportAgeNone: 'Âge : non vérifié',
  exportAgeDeclared: 'Âge : déclaré',
  exportAgeVerified: 'Âge : vérifié',
  exportCount: (count: number) => `${count} ${count < 2 ? 'avis' : 'avis'}`,
  exportDownload: 'Télécharger le fichier JSON',
  eraseButton: 'Effacer mes données',
  eraseConfirmText:
    'Tes avis et ta déclaration d’âge seront effacés, mais pas ton compte Google. Cet appareil sera déconnecté.',
  eraseConfirmButton: 'Confirmer l’effacement',
  erasing: 'Effacement en cours…',
  erasedBody: (backupsUntil: string | null) =>
    backupsUntil
      ? `Tes données sont effacées et cet appareil est déconnecté. Les copies de sauvegarde seront vidées le ${backupsUntil}.`
      : 'Tes données sont effacées et cet appareil est déconnecté. Les copies de sauvegarde sont vidées plus tard.',
  signOutButton: 'Se déconnecter',
  signingOut: 'Déconnexion en cours…',
  signedOut: 'Tu es déconnecté.',
  alreadySignedOut: 'Tu n’étais pas connecté.',
  signOutFailed: 'La déconnexion n’a pas abouti : tu es toujours connecté.',

  // Error codes from CONTRACT.md
  errors: {
    invalid_target: 'La demande est invalide ou incomplète.',
    invalid_rating: 'Choisis une note entière de 1 à 5 étoiles.',
    invalid_text: 'Le commentaire est invalide ou dépasse 500 caractères.',
    invalid_version: 'La version du jeu est invalide.',
    invalid_cursor: 'La liste a changé : recommence depuis le début.',
    unauthenticated: 'Connecte-toi pour continuer.',
    adult_required: 'Une vérification d’âge est requise avant d’envoyer un avis.',
    adult_verification_required:
      'Une vérification réelle de l’âge est requise : la simple déclaration ne suffit pas.',
    denied: 'Cette action n’est pas autorisée pour ce jeu.',
    text_not_allowed: 'Les commentaires ne sont pas autorisés pour ce compte.',
    forbidden: 'Cette action est réservée à l’équipe.',
    origin_mismatch: 'Cette demande a été refusée par sécurité. Recharge la page et réessaie.',
    not_found: 'Élément introuvable.',
    invalid_content_type: 'Le format de la demande n’est pas accepté.',
    rate_limited: 'Trop de demandes : attends une minute avant de réessayer.',
    internal: 'Le service rencontre un problème. Réessaie plus tard.',
    network: 'Aucune réponse du service. Vérifie ta connexion et réessaie.',
    invalid_response: 'Réponse inattendue du service. Réessaie plus tard.',
  } satisfies Record<ErrorCode, string>,
};

export type Texts = typeof fr;

export const en: Texts = {
  sectionTitle: 'Online feedback',
  sendButton: 'Send my opinion',
  myDataButton: 'My data',
  checking: 'Checking…',
  close: 'Close',
  cancel: 'Cancel',
  back: 'Back',
  retry: 'Try again',

  average: (average, count) =>
    `Average: ${average} out of 5 (${count} ${count === 1 ? 'opinion' : 'opinions'})`,
  playersTexts: 'Players’ comments',
  loadMore: 'Show more',
  loadingMore: 'Loading…',
  restartList: 'Start list again',

  yearTitle: 'Check',
  yearLabel: 'Year of birth',
  yearNotKept: 'This year is neither sent nor saved.',
  yearSubmit: 'Continue',
  yearInvalid: (currentYear) =>
    `Enter a valid year of birth between 1900 and ${currentYear}.`,

  notOldEnoughTitle: 'Sign-in unavailable',
  notOldEnoughBody:
    'Sign-in is not possible right now. Everything else still works: you can keep playing and keep your rating on this device.',

  notAllowedTitle: 'Opinion unavailable',
  notAllowedBody: 'This account cannot send an opinion for this game.',

  signInTitle: 'Sign in',
  signInBody: 'To send your opinion, sign in with Google. Your draft stays on this device during sign-in.',
  signIn: 'Sign in',
  signInStorageRefused:
    'This browser cannot keep your draft during sign-in. You can continue anyway or cancel.',
  signInAnyway: 'Sign in anyway',
  redirecting: 'Redirecting to the sign-in page…',
  redirectingLink: 'Open the sign-in page',

  editTitle: (game) => `My opinion about ${game}`,
  starsMissing: 'First choose from 1 to 5 stars.',
  commentLabel: 'Comment (optional)',
  commentPersonal: 'Do not write a name, an address or any other personal information.',
  counter: (count, most) => `${count} of ${most} characters`,
  full: (most) => `The comment has reached the limit of ${most} characters.`,
  publicNotice:
    'A comment may become public after review: never treat it as private.',
  draftNotKept: 'This browser could not keep your draft: it will be lost if you close the page.',
  reviewTitle: 'Review before sending',
  reviewNoComment: 'No comment.',
  continue: 'Review',
  confirmSend: 'Send this opinion',
  sending: 'Sending…',

  draftSaved: 'Your draft stays on this device. Nothing is sent again without your action.',
  sendUncertain: 'No answer from the service: your opinion may have been saved. Check before sending again.',
  checkAgain: 'Check now',
  sentTitle: 'Opinion sent',
  matchingOpinionFound: 'Matching opinion found',
  noTextSent: 'Rating sent without a comment.',
  editAgain: 'Change my opinion',
  withdraw: 'Withdraw my opinion',
  withdrawing: 'Withdrawing…',
  withdrawnTitle: 'Opinion withdrawn',
  withdrawnBody: (backupsUntil) =>
    backupsUntil
      ? `Your opinion has been withdrawn. Backup copies will be emptied on ${backupsUntil}.`
      : 'Your opinion has been withdrawn. Backup copies are emptied later.',
  alreadyGone: 'This opinion was already gone.',

  textStateReceived: 'Comment received: waiting for review.',
  textStateApproved: 'Comment approved: visible publicly.',
  textStateRefused: 'Comment refused: not shown publicly.',
  textStateUnknown: 'Comment status unavailable.',

  myDataTitle: 'My data',
  myDataLoading: 'Loading your opinions…',
  myDataEmpty: 'You have no opinions saved online.',
  myOpinionsList: 'My sent opinions',
  exportButton: 'Export my data',
  exporting: 'Exporting…',
  exportTitle: 'Export of my data',
  exportDate: (date) => `Date: ${date}`,
  exportAgeNone: 'Age: not checked',
  exportAgeDeclared: 'Age: declared',
  exportAgeVerified: 'Age: verified',
  exportCount: (count) => `${count} ${count === 1 ? 'opinion' : 'opinions'}`,
  exportDownload: 'Download JSON file',
  eraseButton: 'Erase my data',
  eraseConfirmText:
    'Your opinions and age declaration will be erased, but not your Google account. This device will be signed out.',
  eraseConfirmButton: 'Confirm erasure',
  erasing: 'Erasing…',
  erasedBody: (backupsUntil) =>
    backupsUntil
      ? `Your data has been erased and this device is signed out. Backup copies will be emptied on ${backupsUntil}.`
      : 'Your data has been erased and this device is signed out. Backup copies are emptied later.',
  signOutButton: 'Sign out',
  signingOut: 'Signing out…',
  signedOut: 'You are signed out.',
  alreadySignedOut: 'You were not signed in.',
  signOutFailed: 'Sign-out did not finish: you are still signed in.',

  errors: {
    invalid_target: 'The request is invalid or incomplete.',
    invalid_rating: 'Choose a whole rating from 1 to 5 stars.',
    invalid_text: 'The comment is invalid or exceeds 500 characters.',
    invalid_version: 'The game version is invalid.',
    invalid_cursor: 'The list has changed: start again from the beginning.',
    unauthenticated: 'Sign in to continue.',
    adult_required: 'An age check is required before sending an opinion.',
    adult_verification_required:
      'A real age check is required: a self-declaration is not enough.',
    denied: 'This action is not allowed for this game.',
    text_not_allowed: 'Comments are not allowed for this account.',
    forbidden: 'This action is reserved for the team.',
    origin_mismatch: 'This request was refused for safety. Reload the page and try again.',
    not_found: 'Item not found.',
    invalid_content_type: 'The request format is not accepted.',
    rate_limited: 'Too many requests: wait a minute before trying again.',
    internal: 'The service is having a problem. Try again later.',
    network: 'No answer from the service. Check your connection and try again.',
    invalid_response: 'Unexpected answer from the service. Try again later.',
  },
};

const both = { fr, en };
export const texts = spoken(both);
