import { useState, useEffect, useCallback } from "react";
import type { TipoPerfil, Usuario, VinculoFamiliar } from "../models/Usuario";
import { authService } from "../services/authService";
import {
  obterSessaoAtiva,
  salvarSessao,
  encerrarSessao,
  type SessaoUsuario,
} from "../services/sessionService";

function extrairMensagem(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  const anyErr = err as { response?: { data?: { erro?: string } } } | null;
  if (anyErr?.response?.data?.erro) {
    return anyErr.response.data.erro;
  }
  return fallback;
}

export function useAuthController() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const sessao = obterSessaoAtiva();
    return sessao ? (sessao as unknown as Usuario) : null;
  });

  const [vinculos, setVinculos] = useState<VinculoFamiliar[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  const atualizarVinculos = useCallback(async (user: Usuario) => {
    try {
      const lista =
        user.tipoPerfil === "CUIDADOR"
          ? await authService.listarPacientesDoCuidador(user.id)
          : await authService.listarCuidadoresDoPaciente(user.id);
      setVinculos(lista);
    } catch {
      // Silencia falha inicial caso ainda não haja vínculos
    }
  }, []);

  // RN03 / RNF06: Sincroniza os vínculos com o Back-end sempre que a sessão ativa muda
  useEffect(() => {
    if (usuario) {
      atualizarVinculos(usuario);
    } else {
      setVinculos([]);
    }
  }, [usuario, atualizarVinculos]);

  async function entrarComGoogleToken(idToken: string, tipoPerfil: TipoPerfil) {
    setCarregando(true);
    setErro(null);
    setMensagemSucesso(null);

    try {
      const user = await authService.loginComContaGoogleNativa(
        idToken,
        tipoPerfil,
      );
      salvarSessao(user as unknown as SessaoUsuario);
      setUsuario(user);
    } catch (err: unknown) {
      setErro(
        extrairMensagem(
          err,
          "Não foi possível autenticar com a conta Google. Verifique se o Back-end está rodando.",
        ),
      );
    } finally {
      setCarregando(false);
    }
  }

  async function entrar(nome: string, email: string, tipoPerfil: TipoPerfil) {
    setCarregando(true);
    setErro(null);
    setMensagemSucesso(null);

    try {
      const emailNormalizado = email.trim().toLowerCase();
      const user = await authService.loginGoogle(
        nome.trim(),
        emailNormalizado,
        tipoPerfil,
      );
      salvarSessao(user as unknown as SessaoUsuario);
      setUsuario(user);
    } catch (err: unknown) {
      setErro(
        extrairMensagem(
          err,
          "Não foi possível conectar ao servidor. Verifique se o Back-end está rodando.",
        ),
      );
    } finally {
      setCarregando(false);
    }
  }

  async function recuperarConta(email: string) {
    setCarregando(true);
    setErro(null);
    setMensagemSucesso(null);

    try {
      const emailNormalizado = email.trim().toLowerCase();
      const user = await authService.recuperarPerfil(emailNormalizado);
      salvarSessao(user as unknown as SessaoUsuario);
      setUsuario(user);
      setMensagemSucesso(`Bem-vindo(a) de volta, ${user.nome}!`);
    } catch {
      setErro(
        "Não foi possível validar o acesso para este e-mail. Confira o endereço ou realize o cadastro.",
      );
    } finally {
      setCarregando(false);
    }
  }

  async function entrarComEmailCadastrado(email: string) {
    await recuperarConta(email);
  }

  async function vincularPorCodigo(codigoVinculo: string) {
    if (!usuario) return;
    setCarregando(true);
    setErro(null);
    setMensagemSucesso(null);

    try {
      await authService.vincularFamiliar(usuario.id, codigoVinculo.trim());
      await atualizarVinculos(usuario);
      setMensagemSucesso("Vínculo familiar conectado com sucesso!");
    } catch (err: unknown) {
      setErro(
        extrairMensagem(
          err,
          "Código inválido. Confira as 6 letras com o paciente.",
        ),
      );
    } finally {
      setCarregando(false);
    }
  }

  async function desvincular(vinculoId: number) {
    if (!usuario) return;
    setCarregando(true);
    setErro(null);
    setMensagemSucesso(null);

    try {
      await authService.desvincularFamiliar(vinculoId);
      await atualizarVinculos(usuario);
      setMensagemSucesso("Vínculo familiar encerrado com sucesso.");
    } catch (err: unknown) {
      setErro(extrairMensagem(err, "Não foi possível encerrar o vínculo."));
    } finally {
      setCarregando(false);
    }
  }

  function sair() {
    encerrarSessao();
    setUsuario(null);
    setVinculos([]);
    setErro(null);
    setMensagemSucesso(null);
  }

  return {
    usuario,
    vinculos,
    carregando,
    erro,
    mensagemSucesso,
    entrarComGoogleToken,
    entrar,
    recuperarConta,
    entrarComEmailCadastrado,
    vincularPorCodigo,
    desvincular,
    sair,
  };
}
