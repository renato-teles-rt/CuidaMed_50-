const STORAGE_KEY = "cuidamed_google_agenda_token";

export function obterTokenGoogleAgendaWeb(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function limparTokenGoogleAgendaWeb(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function conectarGoogleAgendaWeb(): Promise<string> {
  return new Promise((resolve, reject) => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      reject(
        new Error(
          "VITE_GOOGLE_CLIENT_ID não configurado no .env da pasta web.",
        ),
      );
      return;
    }

    const googleObj = (
      window as unknown as {
        google?: {
          accounts?: {
            oauth2?: {
              initTokenClient: (config: {
                client_id: string;
                scope: string;
                callback: (response: {
                  error?: string;
                  access_token?: string;
                }) => void;
              }) => {
                requestAccessToken: (options?: { prompt?: string }) => void;
              };
            };
          };
        };
      }
    ).google;

    if (!googleObj?.accounts?.oauth2) {
      reject(
        new Error(
          "Script do Google Identity ainda não carregou. Recarregue a página.",
        ),
      );
      return;
    }

    const tokenClient = googleObj.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/calendar.events",
      callback: (response) => {
        if (response?.error) {
          reject(new Error(response.error));
          return;
        }
        if (response?.access_token) {
          localStorage.setItem(STORAGE_KEY, response.access_token);
          resolve(response.access_token);
        } else {
          reject(new Error("Token de acesso não retornado pelo Google."));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: "consent" });
  });
}
