/** Polish: the default language. English mirrors these keys (type-checked and tested). */
export default {
  app: {
    name: 'Trip Assistant',
    skipToContent: 'Przejdź do treści',
  },
  nav: {
    label: 'Główna nawigacja',
    trips: 'Wyprawy',
    map: 'Mapa',
    newEntry: 'Nowy wpis',
    explore: 'Odkrywaj',
    more: 'Więcej',
    profile: 'Profil',
    analytics: 'Analityka',
    diagnostics: 'Diagnostyka',
    settings: 'Ustawienia',
    privacy: 'Polityka prywatności',
  },
  soon: {
    text: 'Ta część aplikacji jest w budowie.',
    newEntry: 'Dodawanie wpisów pojawi się wkrótce.',
  },
  auth: {
    loginTitle: 'Zaloguj się',
    registerTitle: 'Załóż konto',
    noAccount: 'Nie masz konta?',
    haveAccount: 'Masz już konto?',
    name: 'Imię lub pseudonim',
    nameMissing: 'Podaj imię lub pseudonim (nie same spacje).',
    email: 'E-mail',
    password: 'Hasło',
    passwordHint: 'Co najmniej {min} znaków.',
    showPassword: 'Pokaż hasło',
    logout: 'Wyloguj',
    logoutFailed: 'Nie udało się wylogować: brak połączenia z serwerem. Spróbuj ponownie.',
    errors: {
      invalid_credentials: 'Nieprawidłowy e-mail lub hasło.',
      email_taken: 'Konto z tym adresem już istnieje. Zaloguj się.',
      too_many_attempts: 'Zbyt wiele prób logowania. Spróbuj ponownie za kilka minut.',
      validation: 'Sprawdź poprawność pól formularza.',
      network: 'Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.',
      timeout: 'Serwer nie odpowiada. Spróbuj ponownie za chwilę.',
      http: 'Coś poszło nie tak po stronie serwera. Spróbuj ponownie.',
    },
  },
  notFound: {
    title: 'Nie ma takiej strony',
    text: 'Adres mógł się zmienić albo zawiera literówkę.',
    back: 'Wróć do wypraw',
  },
  privacy: {
    title: 'Polityka prywatności',
    draft: 'Wersja robocza: części oznaczone [PLACEHOLDER] uzupełni administrator danych.',
    controller: {
      title: 'Administrator danych',
      text: '[PLACEHOLDER: nazwa administratora, adres i e-mail do spraw danych osobowych]',
    },
    data: {
      title: 'Jakie dane przechowujemy',
      text: 'Adres e-mail, imię lub pseudonim i hasło (zapisane wyłącznie jako skrót, którego nie da się odwrócić). Do tego wyprawy, wpisy, zdjęcia i położenie GPS, które sam dodajesz. Położenie zapisujemy tylko wtedy, gdy na to pozwolisz w przeglądarce.',
    },
    storage: {
      title: 'Ciasteczka i pamięć przeglądarki',
      text: 'Używamy jednego niezbędnego ciasteczka, które utrzymuje zalogowanie; nie ma ciasteczek reklamowych ani analitycznych. W pamięci przeglądarki zapisujemy wybrany motyw i język.',
    },
    ai: {
      title: 'Relacje AI',
      text: 'Gdy poprosisz o relację z wyprawy, jej wpisy trafiają przez nasz serwer do modelu AI, który pisze tekst. [PLACEHOLDER: dostawca modelu, kraj przetwarzania, czy dostawca przechowuje dane]',
    },
    rights: {
      title: 'Twoje prawa i okres przechowywania',
      text: '[PLACEHOLDER: podstawa prawna, jak długo przechowujemy dane, prawo dostępu, poprawienia, usunięcia i przeniesienia danych, prawo skargi do organu nadzorczego]',
    },
  },
  settings: {
    title: 'Ustawienia',
    language: 'Język',
    theme: 'Motyw',
  },
  theme: {
    system: 'Systemowy',
    systemNow: 'teraz: {current}',
    light: 'Jasny',
    dark: 'Ciemny',
  },
  language: {
    pl: 'Polski',
    en: 'English',
  },
  common: {
    close: 'Zamknij',
    retry: 'Spróbuj ponownie',
  },
  toasts: {
    region: 'Powiadomienia',
    close: 'Zamknij powiadomienie',
  },
  sync: {
    synced: 'Zsynchronizowano',
    pending: 'Czeka na wysłanie',
    offline: 'Offline',
  },
  tag: {
    remove: 'Usuń tag {name}',
  },
  gallery: {
    label: 'Zdjęcia: {title}',
    track: 'Zdjęcia',
    slide: 'zdjęcie',
    position: '{n} z {total}',
    announce: 'Zdjęcie {n} z {total}',
    previous: 'Poprzednie zdjęcie',
    next: 'Następne zdjęcie',
  },
};
