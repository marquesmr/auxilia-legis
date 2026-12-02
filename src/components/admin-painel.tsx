import { useCallback, useContext, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { BadgeCheck, Ban, BarChart3, Check, CircleDollarSign, Copy, Expand, FilePen, FileText, Files, GripVertical, Link2, Megaphone, MoreVertical, Pencil, Plus, Printer, Repeat2, Scale, Search, Target, Trash2, TriangleAlert, Wallet, X } from "lucide-react";
import {
  MODALIDADES,
  avisoAdminKey,
  avisosAdminEnviados,
  centavosParaCampo,
  cruzaPeriodo,
  dataAlvo,
  exigeLinks,
  ehHomologado,
  linksEmFalta,
  permitePublicacaoNa,
  permiteDoisContratados,
  marcoAdmin,
  anosDePeca,
  formatarPeca,
  daGerenciaAdministrativa,
  sequenciaControle,
  formatarReais,
  intervaloPeriodo,
  marcarAvisosAdmin,
  mascaraDocumento,
  mascaraReais,
  normalizarLink,
  tipoSimples,
  numeroPeca,
  prazoAdminLabel,
  pedePrevisao,
  perfilContratacao,
  precisaAvisoAdmin,
  reaisParaCentavos,
  RETENCOES,
  rotuloNumero,
  rotuloRetencao,
  rotuloTipo,
  somaPagamentos,
  statusAdminLabel,
  urgenciaAdmin,
  type Cotacao,
  type Modalidade,
  type PeriodoRelatorio,
  type ProcessoAdmin,
  type StatusAdmin,
  type UrgenciaAdmin,
  type LinhaControle,
} from "@/lib/admin";
import { apagarAdmin, lerContadorPrevisao, listarAdmin, listarCiAnotacoes, listarCiAvulsas, listarDotacoes, moverAdmin, salvarAdmin, salvarCiAnotacao, salvarContadorPrevisao, salvarDotacao, type ContadorPrevisao } from "@/lib/admin.functions";
import { lerTimbradoEquipe, type TimbradoEquipe } from "@/lib/equipes.functions";
import { cidadeDoTimbrado, termoNoTimbrado, type BlocoTermo } from "@/lib/termo-docx";
import { DOTACOES, dotacaoDocumento, fichaDocumento, type Dotacao } from "@/lib/dotacoes";
import { buscarCnpjPorNome, consultarDocumento, type ConsultaDocumento, type ResultadoNomeCnpj } from "@/lib/cnpj.functions";
import { BotaoRelatorio } from "@/components/botao-relatorio";
import { CampoMes } from "@/components/campo-mes";
import { SoltarProcessoContext } from "@/components/soltar-processo";
import { GraficoAdmin } from "@/components/admin-grafico";
import { LeiLicitacoes } from "@/components/lei-licitacoes";
import { Timbrado, TimbradoRodape } from "@/components/timbrado";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { addDaysIso, ajustarPrazo, formatDate, textoPrazo, todayIso, type Andamento } from "@/lib/prazos";
import { encerraStatus, listaCodigos } from "@/lib/status-catalogo";

type FiltroAdmin = string;
type OrdemAdmin = "numero" | "tipo" | "encerramento";
type GuiaAdmin = "lista" | "estatisticas" | "relatorio" | "comunicacoes" | "setores" | "pareceres" | "links" | "cnpj" | "lei" | "documentos" | "cotacoes" | "lancamento";
type StatusRelatorio = "todos" | StatusAdmin;
type ModoRelatorio = "processos" | "pecas" | "pagamentos";

type FormAdmin = {
  numero: string;
  numeroAno: number;
  referencia: string;
  objeto: string;
  tipo: Modalidade;
  tipoNumero: string;
  tipoAno: number;
  dataInicio: string;
  previsao: string;
  encerramento: string;
  alertaDias: number;
  possuiContrato: boolean;
  vigenciaInicio: string;
  vigenciaFim: string;
  contratado: string;
  documento: string;
  nascimento: string;
  contratado2: string;
  documento2: string;
  nascimento2: string;
  valorTotal: string;
  valorMensal: string;
  valorEstimado: string;
  pagamentoDemanda: boolean;
  retencaoImpostos: boolean;
  retencaoTipo: string;
  retencao: string;
  pagamentos: { id: string; data: string; valor: string; descricao: string; numero?: number; invalido?: boolean; descontoCentavos?: number; retencaoTipo?: string; fornecedor?: 1 | 2; fornecedorNome?: string }[];
  ciNumero: string;
  ciAno: number;
  ciOrigem: string;
  linkAbertura: string;
  linkAberturaNa: boolean;
  linkHomologacao: string;
  linkHomologacaoNa: boolean;
  linkPncp: string;
  linkPncpNa: boolean;
  houveRetificacao: boolean;
  linkRetificacao: string;
  linkCancelamento: string;
  linkCancelamentoNa: boolean;
  parecerNumero: string;
  parecerAno: number;
  parecerNa: boolean;
  status: StatusAdmin;
  nota: string;
};

const FILTROS: { id: string; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "andamento", label: "Em curso" },
  { id: "proposta", label: "Recebendo proposta" },
  { id: "pareceres", label: "Pareceres" },
  { id: "assinatura", label: "Assinatura" },
  { id: "execucao", label: "Execução" },
  { id: "atencao", label: "Vencendo" },
  { id: "encerrados", label: "Encerrados" },
  { id: "cancelados", label: "Cancelados" },
];

const RESERVADOS = new Set(FILTROS.map((item) => item.id));

const ALERTAS = [1, 3, 5, 7, 10, 15, 30, 60, 90];

function filtrosVisiveis() {
  const extras = listaCodigos("administrativo")
    .filter((codigo) => !RESERVADOS.has(codigo) && codigo !== "encerrado" && codigo !== "cancelado")
    .map((codigo) => ({ id: codigo, label: statusAdminLabel(codigo) }));
  const indice = FILTROS.findIndex((item) => item.id === "atencao");
  return [...FILTROS.slice(0, indice), ...extras, ...FILTROS.slice(indice)];
}

function correspondeFiltro(processo: ProcessoAdmin, filtro: string): boolean {
  if (filtro === "todos") return true;
  if (filtro === "andamento") return !encerraStatus("administrativo", processo.status);
  if (filtro === "encerrados") return encerraStatus("administrativo", processo.status) && processo.status !== "cancelado";
  if (filtro === "cancelados") return processo.status === "cancelado";
  if (filtro === "atencao") return precisaAvisoAdmin(processo);
  return processo.status === filtro;
}

const TOM: Record<UrgenciaAdmin, { badge: string; bar: string }> = {
  vencido: { badge: "bg-[var(--card-alerta-soft)] text-[var(--card-alerta)]", bar: "bg-[var(--card-alerta)]" },
  hoje: { badge: "bg-[var(--card-alerta-soft)] text-[var(--card-alerta)]", bar: "bg-[var(--card-alerta)]" },
  proximo: { badge: "bg-[var(--card-aviso-soft)] text-[var(--card-aviso)]", bar: "bg-[var(--card-aviso)]" },
  ok: { badge: "bg-[var(--card-ok-soft)] text-[var(--card-ok)]", bar: "bg-[var(--card-ok)]" },
  encerrado: { badge: "bg-[var(--card-fim-soft)] text-[var(--card-fim)]", bar: "bg-[var(--card-fim)]" },
  cancelado: { badge: "bg-[var(--card-off-soft)] text-[var(--card-off)]", bar: "bg-[var(--card-off)]" },
};

function indiceDoStatus(codigo: string) {
  const lista = listaCodigos("administrativo");
  const indice = lista.indexOf(codigo);
  if (indice >= 0) return indice % 7;
  let soma = 0;
  for (const letra of codigo) soma += letra.charCodeAt(0);
  return soma % 7;
}

const inputCls = "h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted";

const TIPOS_LINK_ANDAMENTO = [
  { id: "publicacao", campo: "linkAbertura", rotulo: "Link de publicação", curto: "publicação" },
  { id: "homologacao", campo: "linkHomologacao", rotulo: "Link de homologação", curto: "homologação" },
  { id: "pncp", campo: "linkPncp", rotulo: "Link do PNCP", curto: "PNCP" },
  { id: "retificacao", campo: "linkRetificacao", rotulo: "Link da retificação", curto: "retificação" },
  { id: "cancelamento", campo: "linkCancelamento", rotulo: "Link de cancelamento", curto: "cancelamento" },
] as const;

type TipoLinkAndamento = (typeof TIPOS_LINK_ANDAMENTO)[number]["id"];

function evento(texto: string, autorNome: string, link?: string): Andamento {
  return { id: crypto.randomUUID(), em: new Date().toISOString(), texto, autorNome, ...(link ? { link } : {}) };
}

function mensagemErro(err: unknown): string {
  const bruto = err instanceof Error ? err.message.trim() : "";
  if (!bruto) return "Não foi possível salvar. Tente de novo.";
  if (/column|coluna|does not exist|não existe|syntax/i.test(bruto)) {
    return "Não foi possível gravar o processo. Atualize a página e tente de novo.";
  }
  return bruto.length < 180 ? bruto : "Não foi possível salvar. Tente de novo.";
}

function vazio(): FormAdmin {
  return {
    numero: "",
    numeroAno: new Date().getFullYear(),
    referencia: "",
    objeto: "",
    tipo: "Pregão",
    tipoNumero: "",
    tipoAno: new Date().getFullYear(),
    dataInicio: todayIso(),
    previsao: addDaysIso(30),
    encerramento: addDaysIso(30),
    alertaDias: 15,
    possuiContrato: false,
    vigenciaInicio: todayIso(),
    vigenciaFim: addDaysIso(365),
    contratado: "",
    documento: "",
    nascimento: "",
    contratado2: "",
    documento2: "",
    nascimento2: "",
    valorTotal: "",
    valorMensal: "",
    valorEstimado: "",
    pagamentoDemanda: false,
    retencaoImpostos: false,
    retencaoTipo: "",
    retencao: "",
    pagamentos: [],
    ciNumero: "",
    ciAno: new Date().getFullYear(),
    ciOrigem: "",
    linkAbertura: "",
    linkAberturaNa: false,
    linkHomologacao: "",
    linkHomologacaoNa: false,
    linkPncp: "",
    linkPncpNa: false,
    houveRetificacao: false,
    linkRetificacao: "",
    linkCancelamento: "",
    linkCancelamentoNa: false,
    parecerNumero: "",
    parecerAno: new Date().getFullYear(),
    parecerNa: false,
    status: "proposta",
    nota: "",
  };
}

function separarNumero(numero: string, ano: number | null): { numero: string; ano: number } {
  const composto = /^(\d{1,6})\/(\d{4})$/.exec(numero.trim());
  if (composto) return { numero: composto[1], ano: Number(composto[2]) };
  const digitos = numero.replace(/\D/g, "").slice(0, 6);
  return { numero: digitos, ano: ano ?? new Date().getFullYear() };
}

function doProcesso(p: ProcessoAdmin): FormAdmin {
  const numero = separarNumero(p.numero, p.numeroAno);
  return {
    numero: numero.numero,
    numeroAno: numero.ano,
    referencia: p.referencia,
    objeto: p.objeto,
    tipo: p.tipo,
    tipoNumero: p.tipoNumero != null ? String(p.tipoNumero) : "",
    tipoAno: p.tipoAno ?? new Date().getFullYear(),
    dataInicio: p.dataInicio,
    previsao: p.previsaoEtapa ?? p.encerramento,
    encerramento: p.encerramento,
    alertaDias: p.alertaDias,
    possuiContrato: perfilContratacao(p.status).contratado || p.possuiContrato,
    vigenciaInicio: p.vigenciaInicio ?? todayIso(),
    vigenciaFim: p.vigenciaFim ?? p.encerramento,
    contratado: p.contratado,
    documento: p.documento,
    nascimento: p.nascimento ?? "",
    contratado2: p.contratado2,
    documento2: p.documento2,
    nascimento2: p.nascimento2 ?? "",
    valorTotal: centavosParaCampo(p.valorTotalCentavos),
    valorMensal: centavosParaCampo(p.valorMensalCentavos),
    valorEstimado: centavosParaCampo(p.valorEstimadoCentavos),
    pagamentoDemanda: p.pagamentoDemanda,
    retencaoImpostos: p.retencaoImpostos,
    retencaoTipo: p.retencaoTipo,
    retencao: centavosParaCampo(p.retencaoCentavos),
    pagamentos: p.pagamentos.map((item) => ({
      id: item.id,
      data: item.data,
      valor: centavosParaCampo(item.valorCentavos),
      descricao: item.descricao,
      numero: item.numero,
      invalido: item.invalido,
      descontoCentavos: item.descontoCentavos,
      retencaoTipo: item.retencaoTipo,
      fornecedor: item.fornecedor,
      fornecedorNome: item.fornecedorNome,
    })),
    ciNumero: p.ciNumero != null ? String(p.ciNumero) : "",
    ciAno: p.ciAno ?? new Date().getFullYear(),
    ciOrigem: p.ciOrigem,
    linkAbertura: p.linkAbertura,
    linkAberturaNa: p.linkAberturaNa,
    linkHomologacao: p.linkHomologacao,
    linkHomologacaoNa: p.linkHomologacaoNa,
    linkPncp: p.linkPncp,
    linkPncpNa: p.linkPncpNa,
    houveRetificacao: Boolean(p.linkRetificacao),
    linkRetificacao: p.linkRetificacao,
    linkCancelamento: p.linkCancelamento,
    linkCancelamentoNa: p.linkCancelamentoNa,
    parecerNumero: p.parecerNa ? "" : p.parecerNumero != null ? String(p.parecerNumero) : "",
    parecerAno: p.parecerAno ?? new Date().getFullYear(),
    parecerNa: p.parecerNa,
    status: p.status,
    nota: "",
  };
}

function errosDeLinks(form: FormAdmin): string[] {
  const erros: string[] = [];
  const campos = [
    ["link de publicação", form.linkAbertura, exigeLinks(form.tipo) && !form.linkAberturaNa],
    ["link de homologação", form.linkHomologacao, ehHomologado(form.status) && !form.linkHomologacaoNa],
    ["link do PNCP", form.linkPncp, false],
  ] as const;
  for (const [nome, valor, obrigatorio] of campos) {
    if (!valor.trim() || (nome === "link de publicação" && form.linkAberturaNa)) {
      if (obrigatorio) erros.push(`Informe o ${nome}.`);
      continue;
    }
    if (!normalizarLink(valor)) erros.push(`O ${nome} está inválido.`);
  }
  if (form.houveRetificacao) {
    if (!form.linkRetificacao.trim()) erros.push("Informe o link da retificação.");
    else if (!normalizarLink(form.linkRetificacao)) erros.push("O link da retificação está inválido.");
  }
  if (form.status === "cancelado" && !form.linkCancelamentoNa) {
    if (!form.linkCancelamento.trim()) erros.push("Informe o link de cancelamento.");
    else if (!normalizarLink(form.linkCancelamento)) erros.push("O link de cancelamento está inválido.");
  }
  return erros;
}

function validar(form: FormAdmin): string[] {
  if (tipoSimples(form.tipo)) {
    const erros: string[] = [];
    if (numeroPeca(form.numero) == null) erros.push("Informe o número do processo.");
    if (!form.referencia.trim()) erros.push("Informe a referência.");
    if (!form.objeto.trim()) erros.push("Informe o objeto.");
    if (numeroPeca(form.ciNumero) == null) erros.push("Informe o número da comunicação interna.");
    if (!form.ciOrigem.trim()) erros.push("Informe de onde veio a comunicação interna.");
    if (form.tipo === "Doação" && numeroPeca(form.tipoNumero) == null) erros.push("Informe o número do tipo.");
    erros.push(...errosDeLinks(form));
    return erros;
  }
  const erros: string[] = [];
  const cancelado = form.status === "cancelado";
  if (numeroPeca(form.numero) == null) erros.push("Informe o número do processo.");
  if (numeroPeca(form.tipoNumero) == null) erros.push("Informe o número do tipo.");
  if (numeroPeca(form.ciNumero) == null) erros.push("Informe o número da comunicação interna.");
  if (!form.ciOrigem.trim()) erros.push("Informe de onde veio a comunicação interna.");
  if (!form.dataInicio) erros.push("Informe a data de início.");
  if (!cancelado) {
    if (!form.objeto.trim()) erros.push("Informe o objeto.");
    if (form.status !== "cancelado" && !form.parecerNa && numeroPeca(form.parecerNumero) == null) erros.push("Informe o número do parecer do agente de contratações.");
  }
  if (pedePrevisao(form.status) && !form.previsao) erros.push("Informe a data do prazo.");
  const perfilForm = perfilContratacao(form.status);
  if (form.status === "encerrado") {
    if (!form.encerramento) erros.push("Informe a data de encerramento.");
    else if (form.dataInicio && form.encerramento < form.dataInicio) erros.push("O encerramento não pode ser antes do início.");
    if (!form.contratado.trim()) erros.push("Informe o contratado.");
    const digitos = form.documento.replace(/\D/g, "");
    if (digitos.length !== 11 && digitos.length !== 14) erros.push("Informe o CPF ou o CNPJ.");
    if (digitos.length === 11 && !form.nascimento) erros.push("Informe a data de nascimento.");
    if (reaisParaCentavos(form.valorTotal) == null) erros.push("Informe o valor da contratação ou aquisição.");
  } else if (perfilForm.contratado) {
    if (!form.contratado.trim()) erros.push("Informe os dados do contratado.");
    if (perfilForm.fim) {
      if (!form.vigenciaInicio || !form.vigenciaFim) erros.push("Informe a vigência do contrato.");
      else if (form.vigenciaFim < form.vigenciaInicio) erros.push("A vigência termina antes de começar.");
    }
    if (reaisParaCentavos(form.valorTotal) == null) erros.push(perfilForm.fim ? "Informe o valor anual do contrato." : "Informe o valor homologado.");
    if (perfilForm.fim && !form.pagamentoDemanda && reaisParaCentavos(form.valorMensal) == null) erros.push("Informe o valor mensal do contrato.");
    if (form.documento.replace(/\D/g, "").length === 11 && !form.nascimento) erros.push("Informe a data de nascimento.");
  } else if (!form.pagamentoDemanda && form.valorEstimado.trim() && reaisParaCentavos(form.valorEstimado) == null) {
    erros.push("O valor estimado está inválido.");
  }
  if (form.retencaoImpostos && form.status !== "cancelado") {
    const retencao = reaisParaCentavos(form.retencao);
    const mensal = reaisParaCentavos(form.valorMensal);
    if (retencao == null || retencao <= 0) erros.push("Informe o valor da retenção de impostos.");
    else if (!RETENCOES.some((item) => item.id === form.retencaoTipo)) erros.push("Informe o tipo da retenção.");
    else if (!form.pagamentoDemanda && mensal != null && retencao > mensal) erros.push("A retenção não pode ser maior que o valor mensal.");
  }
  if (permiteDoisContratados(form.tipo) && (form.status === "encerrado" || perfilForm.contratado)) {
    const nome2 = form.contratado2.trim();
    const doc2 = form.documento2.replace(/\D/g, "");
    if (nome2 || form.documento2.trim()) {
      if (!nome2) erros.push("Informe o segundo contratado ou fornecedor.");
      if (doc2 && doc2.length !== 11 && doc2.length !== 14) erros.push("O CPF ou CNPJ do segundo contratado ou fornecedor está inválido.");
      else if (form.status === "encerrado" && nome2 && doc2.length !== 11 && doc2.length !== 14) erros.push("Informe o CPF ou o CNPJ do segundo contratado ou fornecedor.");
      if (doc2.length === 11 && !form.nascimento2) erros.push("Informe a data de nascimento do segundo contratado.");
    }
  }
  erros.push(...errosDeLinks(form));
  return erros;
}

function mudancas(antes: ProcessoAdmin, form: FormAdmin): string | null {
  const partes: string[] = [];
  const numeroNovo = rotuloNumero(String(numeroPeca(form.numero) ?? ""), form.numeroAno);
  if (rotuloNumero(antes.numero, antes.numeroAno) !== numeroNovo) partes.push(`o número para ${numeroNovo}`);
  if (antes.referencia !== form.referencia.trim()) partes.push("a referência");
  if (antes.objeto !== form.objeto.trim()) partes.push("o objeto");
  const tipoNovo = rotuloTipo(form.tipo, numeroPeca(form.tipoNumero), form.tipoAno);
  if (rotuloTipo(antes.tipo, antes.tipoNumero, antes.tipoAno) !== tipoNovo) partes.push(`o tipo para ${tipoNovo}`);
  if (antes.dataInicio !== form.dataInicio) partes.push("a data de início");
  if (antes.status !== form.status) partes.push(`o status para ${statusAdminLabel(form.status)}`);
  if (pedePrevisao(form.status) && (antes.previsaoEtapa ?? "") !== form.previsao) partes.push(`o prazo para ${formatDate(form.previsao)}`);
  if (form.status === "encerrado" && antes.encerramento !== form.encerramento) partes.push(`o encerramento para ${formatDate(form.encerramento)}`);
  if (perfilContratacao(form.status).contratado && !antes.possuiContrato) partes.push("a contratada");
  if (antes.alertaDias !== form.alertaDias) partes.push("a antecedência do aviso");
  const ciNova = formatarPeca(numeroPeca(form.ciNumero), form.ciAno);
  const parecerNovo = form.parecerNa ? "N/A" : formatarPeca(numeroPeca(form.parecerNumero), form.parecerAno);
  if (formatarPeca(antes.ciNumero, antes.ciAno) !== ciNova) partes.push(`a comunicação interna para ${ciNova}`);
  if (antes.ciOrigem !== form.ciOrigem.trim()) partes.push("a origem da comunicação interna");
  const publicacaoNa = form.linkAberturaNa;
  const aberturaNova = publicacaoNa ? "N/A" : normalizarLink(form.linkAbertura) || "";
  if ((antes.linkAberturaNa ? "N/A" : antes.linkAbertura || "") !== aberturaNova) partes.push(publicacaoNa ? "a publicação para N/A" : "o link de publicação");
  const homologacaoNova = form.linkHomologacaoNa ? "N/A" : normalizarLink(form.linkHomologacao) || "";
  if ((antes.linkHomologacaoNa ? "N/A" : antes.linkHomologacao || "") !== homologacaoNova) partes.push(form.linkHomologacaoNa ? "a homologação para N/A" : "o link de homologação");
  const pncpNovo = form.linkPncpNa ? "N/A" : normalizarLink(form.linkPncp) || "";
  if ((antes.linkPncpNa ? "N/A" : antes.linkPncp || "") !== pncpNovo) partes.push(form.linkPncpNa ? "o PNCP para N/A" : "o link do PNCP");
  const retificacaoNova = form.houveRetificacao ? normalizarLink(form.linkRetificacao) || "" : "";
  if ((antes.linkRetificacao || "") !== retificacaoNova) partes.push(retificacaoNova ? "o link da retificação" : "a retificação");
  const cancelamentoNovo = form.status === "cancelado" ? (form.linkCancelamentoNa ? "N/A" : normalizarLink(form.linkCancelamento) || "") : "";
  if ((antes.linkCancelamentoNa ? "N/A" : antes.linkCancelamento || "") !== cancelamentoNovo) partes.push(form.linkCancelamentoNa ? "o cancelamento para N/A" : cancelamentoNovo ? "o link de cancelamento" : "o cancelamento");
  if ((antes.parecerNa ? "N/A" : formatarPeca(antes.parecerNumero, antes.parecerAno)) !== parecerNovo) partes.push(`o parecer para ${parecerNovo}`);
  if (!partes.length) return null;
  if (partes.length === 1) return `Alterou ${partes[0]}.`;
  const ultimo = partes.pop();
  return `Alterou ${partes.join(", ")} e ${ultimo}.`;
}

function montar(form: FormAdmin, base: Pick<ProcessoAdmin, "id" | "historico" | "equipeId" | "autorId" | "autorNome" | "cotacoes">): ProcessoAdmin {
  if (tipoSimples(form.tipo)) {
    const hoje = todayIso();
    const doacao = form.tipo === "Doação";
    return {
      id: base.id,
      numero: String(numeroPeca(form.numero) ?? ""),
      numeroAno: form.numeroAno,
      referencia: form.referencia.trim(),
      objeto: form.objeto.trim(),
      tipo: form.tipo,
      tipoNumero: doacao ? numeroPeca(form.tipoNumero) : null,
      tipoAno: doacao ? form.tipoAno : null,
      dataInicio: hoje,
      previsaoEtapa: null,
      encerramento: hoje,
      alertaDias: form.alertaDias,
      possuiContrato: false,
      vigenciaInicio: null,
      vigenciaFim: null,
      contratado: "",
      documento: "",
      nascimento: null,
      contratado2: "",
      documento2: "",
      nascimento2: null,
      valorTotalCentavos: null,
      valorMensalCentavos: null,
      valorEstimadoCentavos: form.status === "execucao" || form.status === "encerrado" ? null : reaisParaCentavos(form.valorEstimado),
      pagamentoDemanda: false,
      retencaoImpostos: false,
      retencaoTipo: "",
      retencaoCentavos: null,
      pagamentos: [],
      cotacoes: base.cotacoes ?? [],
      ciNumero: numeroPeca(form.ciNumero),
      ciAno: form.ciAno,
      ciOrigem: form.ciOrigem.trim(),
      linkAbertura: "",
      linkAberturaNa: false,
      linkHomologacao: normalizarLink(form.linkHomologacao) || "",
      linkHomologacaoNa: form.linkHomologacaoNa,
      linkPncp: normalizarLink(form.linkPncp) || "",
      linkPncpNa: form.linkPncpNa,
      linkRetificacao: form.houveRetificacao ? normalizarLink(form.linkRetificacao) || "" : "",
      linkCancelamento: form.status === "cancelado" && !form.linkCancelamentoNa ? normalizarLink(form.linkCancelamento) || "" : "",
      linkCancelamentoNa: form.status === "cancelado" && form.linkCancelamentoNa,
      parecerNumero: null,
      parecerAno: null,
      parecerNa: false,
      status: form.status,
      historico: base.historico,
      equipeId: base.equipeId,
      autorId: base.autorId,
      autorNome: base.autorNome,
    };
  }
  const perfil = perfilContratacao(form.status);
  const encerrado = form.status === "encerrado";
  const cancelado = form.status === "cancelado";
  const comValor = encerrado;
  const previsao = pedePrevisao(form.status) ? form.previsao : null;
  const encerramento =
    form.status === "encerrado"
      ? form.encerramento
      : perfil.fim
        ? form.vigenciaFim || form.dataInicio
        : previsao || form.dataInicio;
  const demanda = form.pagamentoDemanda && !cancelado;
  const pagamentos = tipoSimples(form.tipo)
    ? []
    : form.pagamentos.flatMap((item) => {
        if (item.invalido && item.numero) return [{ id: item.id, data: "", valorCentavos: 0, descricao: "", numero: item.numero, invalido: true as const }];
        const valor = reaisParaCentavos(item.valor);
        if (valor == null) return [];
        return [{ id: item.id, data: item.data, valorCentavos: valor, descricao: item.descricao.trim(), ...(item.numero ? { numero: item.numero } : {}), ...(item.descontoCentavos ? { descontoCentavos: item.descontoCentavos, ...(item.retencaoTipo ? { retencaoTipo: item.retencaoTipo } : {}) } : {}), ...(item.fornecedor && item.fornecedorNome ? { fornecedor: item.fornecedor, fornecedorNome: item.fornecedorNome } : {}) }];
      });
  return {
    id: base.id,
    numero: String(numeroPeca(form.numero) ?? ""),
    numeroAno: form.numeroAno,
    referencia: form.referencia.trim(),
    objeto: form.objeto.trim(),
    tipo: form.tipo,
    tipoNumero: numeroPeca(form.tipoNumero),
    tipoAno: form.tipoAno,
    dataInicio: form.dataInicio,
    previsaoEtapa: previsao,
    encerramento,
    alertaDias: form.alertaDias,
    possuiContrato: perfil.contratado,
    vigenciaInicio: perfil.fim ? form.vigenciaInicio : null,
    vigenciaFim: perfil.fim ? form.vigenciaFim : null,
    contratado: perfil.contratado || encerrado ? form.contratado.trim() : "",
    documento: perfil.contratado || encerrado ? form.documento.trim() : "",
    nascimento: (perfil.contratado || encerrado) && form.documento.replace(/\D/g, "").length === 11 ? form.nascimento || null : null,
    contratado2: (perfil.contratado || encerrado) && permiteDoisContratados(form.tipo) ? form.contratado2.trim() : "",
    documento2: (perfil.contratado || encerrado) && permiteDoisContratados(form.tipo) ? form.documento2.trim() : "",
    nascimento2: (perfil.contratado || encerrado) && permiteDoisContratados(form.tipo) && form.documento2.replace(/\D/g, "").length === 11 ? form.nascimento2 || null : null,
    valorTotalCentavos: comValor || perfil.contratado ? reaisParaCentavos(form.valorTotal) : null,
    valorMensalCentavos: demanda ? somaPagamentos(pagamentos) : perfil.fim ? reaisParaCentavos(form.valorMensal) : null,
    valorEstimadoCentavos: demanda || perfil.contratado || encerrado ? null : reaisParaCentavos(form.valorEstimado),
    pagamentoDemanda: demanda,
    retencaoImpostos: form.retencaoImpostos && !cancelado && !tipoSimples(form.tipo),
    retencaoTipo: form.retencaoImpostos && !cancelado && !tipoSimples(form.tipo) ? form.retencaoTipo : "",
    retencaoCentavos: form.retencaoImpostos && !cancelado && !tipoSimples(form.tipo) ? reaisParaCentavos(form.retencao) : null,
    pagamentos,
    cotacoes: base.cotacoes ?? [],
    ciNumero: numeroPeca(form.ciNumero),
    ciAno: form.ciAno,
    ciOrigem: form.ciOrigem.trim(),
    linkAbertura: form.linkAberturaNa ? "" : normalizarLink(form.linkAbertura) || "",
    linkAberturaNa: form.linkAberturaNa,
    linkHomologacao: form.linkHomologacaoNa ? "" : normalizarLink(form.linkHomologacao) || "",
    linkHomologacaoNa: form.linkHomologacaoNa,
    linkPncp: form.linkPncpNa ? "" : normalizarLink(form.linkPncp) || "",
    linkPncpNa: form.linkPncpNa,
    linkRetificacao: form.houveRetificacao ? normalizarLink(form.linkRetificacao) || "" : "",
    linkCancelamento: form.status === "cancelado" && !form.linkCancelamentoNa ? normalizarLink(form.linkCancelamento) || "" : "",
    linkCancelamentoNa: form.status === "cancelado" && form.linkCancelamentoNa,
    parecerNumero: cancelado || form.parecerNa ? null : numeroPeca(form.parecerNumero),
    parecerAno: cancelado || form.parecerNa ? null : form.parecerAno,
    parecerNa: !cancelado && form.parecerNa,
    status: form.status,
    historico: base.historico,
    equipeId: base.equipeId,
    autorId: base.autorId,
    autorNome: base.autorNome,
  };
}

function linhasFornecedorCotacao() {
  return [0, 1, 2].map(() => ({ id: crypto.randomUUID(), fornecedor: "", documento: "", valor: "", data: todayIso() }));
}

type LinhaFornecedorCotacao = ReturnType<typeof linhasFornecedorCotacao>[number];

function TelaCotacoes({
  processos,
  processoId,
  onProcesso,
  descricao,
  onDescricao,
  fornecedores,
  onFornecedores,
  onDocumento,
  onLancar,
  onSalvar,
}: {
  processos: ProcessoAdmin[];
  processoId: string;
  onProcesso: (id: string) => void;
  descricao: string;
  onDescricao: (valor: string) => void;
  fornecedores: LinhaFornecedorCotacao[];
  onFornecedores: (valor: LinhaFornecedorCotacao[] | ((atual: LinhaFornecedorCotacao[]) => LinhaFornecedorCotacao[])) => void;
  onDocumento: (id: string, texto: string) => void;
  onLancar: () => void;
  onSalvar: (processoId: string, cotacaoId: string, descricao: string, fornecedores: LinhaFornecedorCotacao[]) => boolean;
}) {
  const ordenados = [...processos].sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
  const lancadas = ordenados.flatMap((processo) => (processo.cotacoes ?? []).map((cotacao) => ({ processo, cotacao })));
  const [vista, setVista] = useState<{ processo: string; descricao: string; fornecedor: Cotacao["fornecedores"][number] } | null>(null);
  const [editando, setEditando] = useState<{ processoId: string; cotacaoId: string; descricao: string; fornecedores: LinhaFornecedorCotacao[] } | null>(null);
  function documentoEdicao(id: string, texto: string) {
    const documento = mascaraDocumento(texto);
    const digitos = documento.replace(/\D/g, "");
    setEditando((atual) => atual && { ...atual, fornecedores: atual.fornecedores.map((item) => (item.id === id ? { ...item, documento } : item)) });
    if (digitos.length !== 14) return;
    void consultarDocumento({ data: { documento: digitos, nascimento: "" } })
      .then((consulta) => {
        if (consulta.tipo !== "cnpj" || !consulta.razaoSocial) return;
        setEditando((atual) => atual && { ...atual, fornecedores: atual.fornecedores.map((item) => (item.id === id && item.documento.replace(/\D/g, "") === digitos ? { ...item, fornecedor: consulta.razaoSocial } : item)) });
      })
      .catch(() => undefined);
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-2xl text-ink">Cotações</h2>
        <p className="mt-1 text-sm text-muted">Lance a cotação e veja em qual processo cada uma está vinculada.</p>
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-sheet p-4">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Processo
          <select value={processoId} onChange={(evento) => onProcesso(evento.target.value)} className={inputCls + " font-normal"}>
            {ordenados.length === 0 && <option value="">Nenhum processo</option>}
            {ordenados.map((item) => (
              <option key={item.id} value={item.id}>
                {rotuloLista(item)}
              </option>
            ))}
          </select>
        </label>
        <Campo label="Descrição">
          <input value={descricao} onChange={(evento) => onDescricao(evento.target.value)} className={inputCls} placeholder="Opcional" />
        </Campo>
        {fornecedores.map((linha, indice) => (
          <div key={linha.id} className="rounded-xl border border-line p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-ink">Fornecedor {indice + 1}</p>
              {fornecedores.length > 1 && (
                <button type="button" onClick={() => onFornecedores((atual) => atual.filter((item) => item.id !== linha.id))} className="text-sm font-medium text-seal">
                  Remover
                </button>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <Campo label="Nome">
                <input
                  value={linha.fornecedor}
                  onChange={(evento) => onFornecedores((atual) => atual.map((item) => (item.id === linha.id ? { ...item, fornecedor: evento.target.value } : item)))}
                  className={inputCls}
                  placeholder="Nome ou razão social"
                />
              </Campo>
              <Campo label="CPF ou CNPJ">
                <input value={linha.documento} onChange={(evento) => onDocumento(linha.id, evento.target.value)} className={inputCls} inputMode="numeric" placeholder="000.000.000-00" />
              </Campo>
              <Campo label="Data">
                <input
                  type="date"
                  value={linha.data}
                  onChange={(evento) => onFornecedores((atual) => atual.map((item) => (item.id === linha.id ? { ...item, data: evento.target.value } : item)))}
                  className={inputCls}
                />
              </Campo>
              <Campo label="Valor">
                <input
                  value={linha.valor}
                  onChange={(evento) => onFornecedores((atual) => atual.map((item) => (item.id === linha.id ? { ...item, valor: mascaraReais(evento.target.value) } : item)))}
                  className={inputCls}
                  inputMode="decimal"
                  placeholder="0,00"
                />
              </Campo>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onFornecedores((atual) => [...atual, { id: crypto.randomUUID(), fornecedor: "", documento: "", valor: "", data: todayIso() }])}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium text-ink"
          >
            Outro fornecedor
          </button>
          <button type="button" onClick={onLancar} className="inline-flex h-11 items-center justify-center rounded-xl bg-pine px-4 text-sm font-medium text-sheet">
            Vincular
          </button>
        </div>
      </div>
      <div>
        <h3 className="font-display text-xl text-ink">Já lançadas</h3>
        {lancadas.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nenhuma cotação lançada.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {lancadas.map(({ processo, cotacao }, indice) => {
              const aberta = editando?.cotacaoId === cotacao.id ? editando : null;
              return (
              <li key={cotacao.id} className={"rounded-xl border border-line px-4 py-3 text-sm " + (indice % 2 === 0 ? "bg-paper" : "bg-sheet")}>
                {aberta ? (
                  <div className="flex flex-col gap-3">
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                      Processo
                      <select value={aberta.processoId} onChange={(evento) => setEditando({ ...aberta, processoId: evento.target.value })} className={inputCls + " font-normal"}>
                        {ordenados.map((item) => (
                          <option key={item.id} value={item.id}>{rotuloLista(item)}</option>
                        ))}
                      </select>
                    </label>
                    <Campo label="Descrição">
                      <input value={aberta.descricao} onChange={(evento) => setEditando({ ...aberta, descricao: evento.target.value })} className={inputCls} placeholder="Opcional" />
                    </Campo>
                    {aberta.fornecedores.map((linha, ordem) => (
                      <div key={linha.id} className="rounded-xl border border-line bg-sheet p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="font-medium text-ink">Fornecedor {ordem + 1}</p>
                          {aberta.fornecedores.length > 1 ? (
                            <button type="button" onClick={() => setEditando({ ...aberta, fornecedores: aberta.fornecedores.filter((item) => item.id !== linha.id) })} className="text-sm font-medium text-seal">Remover</button>
                          ) : null}
                        </div>
                        <div className="grid gap-3 md:grid-cols-4">
                          <Campo label="Nome">
                            <input value={linha.fornecedor} onChange={(evento) => setEditando({ ...aberta, fornecedores: aberta.fornecedores.map((item) => item.id === linha.id ? { ...item, fornecedor: evento.target.value } : item) })} className={inputCls} />
                          </Campo>
                          <Campo label="CPF ou CNPJ">
                            <input value={linha.documento} onChange={(evento) => documentoEdicao(linha.id, evento.target.value)} className={inputCls} inputMode="numeric" />
                          </Campo>
                          <Campo label="Data">
                            <input type="date" value={linha.data} onChange={(evento) => setEditando({ ...aberta, fornecedores: aberta.fornecedores.map((item) => item.id === linha.id ? { ...item, data: evento.target.value } : item) })} className={inputCls} />
                          </Campo>
                          <Campo label="Valor">
                            <input value={linha.valor} onChange={(evento) => setEditando({ ...aberta, fornecedores: aberta.fornecedores.map((item) => item.id === linha.id ? { ...item, valor: mascaraReais(evento.target.value) } : item) })} className={inputCls} inputMode="decimal" />
                          </Campo>
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setEditando({ ...aberta, fornecedores: [...aberta.fornecedores, { id: crypto.randomUUID(), fornecedor: "", documento: "", valor: "", data: todayIso() }] })} className="inline-flex h-10 items-center rounded-xl border border-line px-3 text-sm font-medium text-ink">Outro fornecedor</button>
                      <button type="button" onClick={() => { if (onSalvar(aberta.processoId, aberta.cotacaoId, aberta.descricao, aberta.fornecedores)) setEditando(null); }} className="inline-flex h-10 items-center rounded-xl bg-pine px-3 text-sm font-medium text-sheet">Salvar</button>
                      <button type="button" onClick={() => setEditando(null)} className="inline-flex h-10 items-center rounded-xl border border-line px-3 text-sm font-medium text-ink">Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="font-medium text-ink">{rotuloLista(processo)}{cotacao.descricao ? ` · ${cotacao.descricao}` : ""}</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {cotacao.fornecedores.map((fornecedor, ordem) => (
                        <li key={`${cotacao.id}-${ordem}`} className="flex items-center gap-3">
                          <p className="min-w-0 flex-1 text-muted">{formatDate(fornecedor.data)} · {fornecedor.fornecedor} · {formatarReais(fornecedor.valorCentavos)}</p>
                          <div className="ml-auto flex shrink-0 items-center gap-3">
                            <button type="button" onClick={() => setVista({ processo: rotuloLista(processo), descricao: cotacao.descricao, fornecedor })} className="text-sm font-medium text-pine">Ver</button>
                            <button type="button" onClick={() => setEditando({ processoId: processo.id, cotacaoId: cotacao.id, descricao: cotacao.descricao, fornecedores: cotacao.fornecedores.map((item) => ({ id: crypto.randomUUID(), fornecedor: item.fornecedor, documento: item.documento, valor: centavosParaCampo(item.valorCentavos), data: item.data })) })} className="text-sm font-medium text-ink">Editar</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </div>
      {vista ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={() => setVista(null)}>
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-[1.75rem] border border-pine bg-sheet p-5" onClick={(evento) => evento.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl text-ink">Fornecedor</h3>
                <p className="mt-1 text-sm text-muted">{vista.processo}</p>
                {vista.descricao ? <p className="text-sm text-ink">{vista.descricao}</p> : null}
              </div>
              <button type="button" onClick={() => setVista(null)} className="grid size-9 shrink-0 place-items-center rounded-xl bg-pine text-sheet" aria-label="Fechar"><X className="size-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-line bg-paper px-3 py-3 text-sm">
              <p className="font-medium text-ink">{vista.fornecedor.fornecedor}</p>
              <p className="mt-1 text-ink">{vista.fornecedor.documento}</p>
              <p className="mt-1 text-muted">{formatDate(vista.fornecedor.data)} · {formatarReais(vista.fornecedor.valorCentavos)}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AdminPainel({
  equipeAtual,
  equipes,
  meuNome,
  sinalNovo,
  onToast,
  processosIniciais,
  cargaId,
  abasIniciais,
  children,
  onTelaDocumento,
}: {
  equipeAtual: string | null;
  equipes: { id: string; nome: string; membros?: { nome: string }[] }[];
  meuNome: string;
  sinalNovo: number;
  onToast: (mensagem: string) => void;
  processosIniciais: ProcessoAdmin[];
  cargaId: number;
  abasIniciais: string[];
  children: ReactNode;
  onTelaDocumento?: (aberta: boolean) => void;
}) {
  const { user } = useCurrentUserState();
  const [lista, setLista] = useState<ProcessoAdmin[]>(processosIniciais);
  const [pronto, setPronto] = useState(cargaId > 0);
  const [guia, setGuia] = useState<GuiaAdmin>("lista");
  const [docCheio, setDocCheio] = useState(false);
  const [filtro, setFiltro] = useState<FiltroAdmin>("todos");
  const [tipoAba, setTipoAba] = useState<string>("todos");
  const [abasExtra, setAbasExtra] = useState<string[]>(abasIniciais);
  const [busca, setBusca] = useState("");
  const [ordemCampo, setOrdemCampo] = useState<OrdemAdmin>("numero");
  const [ordemDir, setOrdemDir] = useState<"asc" | "desc">("asc");
  const [parte, setParte] = useState(0);
  const telaPequena = useTelaPequena();
  const [form, setForm] = useState<FormAdmin>(vazio);
  const [editing, setEditing] = useState<ProcessoAdmin | null>(null);
  const [erros, setErros] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [cotacaoProcesso, setCotacaoProcesso] = useState("");
  const [cotacaoDescricao, setCotacaoDescricao] = useState("");
  const [cotacaoFornecedores, setCotacaoFornecedores] = useState<{ id: string; fornecedor: string; documento: string; valor: string; data: string }[]>(() => linhasFornecedorCotacao());
  const [andamentoId, setAndamentoId] = useState<string | null>(null);
  const [notaAndamento, setNotaAndamento] = useState("");
  const [statusAndamento, setStatusAndamento] = useState<StatusAdmin>("proposta");
  const [novoEncerramento, setNovoEncerramento] = useState("");
  const [vigenciaInicioAnd, setVigenciaInicioAnd] = useState("");
  const [vigenciaFimAnd, setVigenciaFimAnd] = useState("");
  const [contratadoAnd, setContratadoAnd] = useState("");
  const [documentoAnd, setDocumentoAnd] = useState("");
  const [nascimentoAnd, setNascimentoAnd] = useState("");
  const [contratado2And, setContratado2And] = useState("");
  const [documento2And, setDocumento2And] = useState("");
  const [nascimento2And, setNascimento2And] = useState("");
  const [valorAnd, setValorAnd] = useState("");
  const [pagAndData, setPagAndData] = useState("");
  const [pagAndValor, setPagAndValor] = useState("");
  const [pagAndDescricao, setPagAndDescricao] = useState("");
  const [pagAndFornecedor, setPagAndFornecedor] = useState<"" | "1" | "2">("");
  const [outroValor, setOutroValor] = useState(false);
  const [escolhaLink, setEscolhaLink] = useState(false);
  const [linksAndamento, setLinksAndamento] = useState<Partial<Record<TipoLinkAndamento, string>>>({});
  const [homologacaoNaAnd, setHomologacaoNaAnd] = useState(false);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("mensal");
  const [ancora, setAncora] = useState(() => todayIso().slice(0, 7));
  const [statusRelatorio, setStatusRelatorio] = useState<StatusRelatorio>("todos");
  const [relatorio, setRelatorio] = useState<{
    rotulo: string;
    inicio: string;
    fim: string;
    itens: ProcessoAdmin[];
  } | null>(null);
  const [modoRelatorio, setModoRelatorio] = useState<ModoRelatorio>("processos");
  const [anoPecas, setAnoPecas] = useState("todos");
  const [relatorioPecas, setRelatorioPecas] = useState<{ rotulo: string; itens: ProcessoAdmin[] } | null>(null);
  const [anotacoesCi, setAnotacoesCi] = useState<{ ano: number; numero: number; destino: string; desativada: boolean }[]>([]);
  const [ciAvulsas, setCiAvulsas] = useState<{ ano: number; numero: number; referencia: string }[]>([]);
  const sinalVisto = useRef(sinalNovo);
  const listaGeracao = useRef(0);
  const listaViva = useRef<ProcessoAdmin[]>([]);
  const filaPagamento = useRef(Promise.resolve());
  listaViva.current = lista;
  const cargaVista = useRef(0);

  useEffect(() => {
    if (cargaId === 0 || cargaVista.current === cargaId) return;
    cargaVista.current = cargaId;
    setLista(processosIniciais);
    setAbasExtra(abasIniciais.filter((nome) => !(MODALIDADES as readonly string[]).includes(nome)));
    setPronto(true);
  }, [cargaId, processosIniciais, abasIniciais]);

  useEffect(() => {
    if (sinalNovo === sinalVisto.current) return;
    sinalVisto.current = sinalNovo;
    setEditing(null);
    setForm(vazio());
    setErros([]);
    setGuia("lancamento");
  }, [sinalNovo]);

  useEffect(() => {
    if (!user?.id) return;
    void listarCiAnotacoes()
      .then(setAnotacoesCi)
      .catch(() => undefined);
    void listarCiAvulsas()
      .then(setCiAvulsas)
      .catch(() => undefined);
  }, [user?.id, cargaId]);

  useEffect(() => {
    setParte(0);
  }, [filtro, busca, tipoAba, ordemCampo, ordemDir, equipeAtual, telaPequena]);

  useEffect(() => {
    if (!pronto || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const disparar = () => {
      const enviados = new Set(avisosAdminEnviados());
      const novos: string[] = [];
      let mostrados = 0;
      for (const item of lista.filter((p) => precisaAvisoAdmin(p))) {
        const key = avisoAdminKey(item);
        if (enviados.has(key)) continue;
        novos.push(key);
        if (mostrados < 3) {
          try {
            new Notification("Processo administrativo", {
              body: `${rotuloNumero(item.numero, item.numeroAno)} — ${item.objeto}. ${prazoAdminLabel(item)}.`,
              tag: item.id,
            });
            mostrados += 1;
          } catch {
            /* navegador recusou a notificação */
          }
        }
      }
      if (novos.length) marcarAvisosAdmin(novos);
    };
    disparar();
    const id = window.setInterval(disparar, 60_000);
    return () => window.clearInterval(id);
  }, [pronto, lista]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const itens = lista.filter((p) => {
      const situacao = correspondeFiltro(p, filtro);
      if (!situacao || (tipoAba !== "todos" && p.tipo !== tipoAba)) return false;
      if (!q) return true;
      return [rotuloNumero(p.numero, p.numeroAno), rotuloTipo(p.tipo, p.tipoNumero, p.tipoAno), p.referencia, p.objeto, p.tipo, p.contratado, p.contratado2, p.autorNome, p.ciOrigem, formatarPeca(p.ciNumero, p.ciAno), formatarPeca(p.parecerNumero, p.parecerAno)]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    const fator = ordemDir === "asc" ? 1 : -1;
    return [...itens].sort((a, b) => {
      const numero = a.numero.localeCompare(b.numero, "pt-BR", { numeric: true });
      if (ordemCampo === "numero") return numero * fator;
      if (ordemCampo === "tipo") return (a.tipo.localeCompare(b.tipo, "pt-BR") || numero) * fator;
      const faixa = faixaPrazo(a.status) - faixaPrazo(b.status);
      if (faixa !== 0) return faixa;
      if (faixaPrazo(a.status) >= 2) return numero;
      const semDia = (semDiaPrazo(a) ? 1 : 0) - (semDiaPrazo(b) ? 1 : 0);
      if (semDia !== 0) return semDia;
      return (ajustarPrazo(dataAlvo(a)).localeCompare(ajustarPrazo(dataAlvo(b))) || numero) * fator;
    });
  }, [lista, filtro, busca, tipoAba, ordemCampo, ordemDir]);

  const porParte = telaPequena ? 8 : 12;
  const totalPartes = Math.max(1, Math.ceil(filtrados.length / porParte));
  const parteAtual = Math.min(parte, totalPartes - 1);
  const daParte = filtrados.slice(parteAtual * porParte, parteAtual * porParte + porParte);
  const atencao = lista.filter((p) => precisaAvisoAdmin(p));
  const tiposVisiveis = [...MODALIDADES, ...abasExtra];
  const tiposComLancamento = tiposVisiveis.filter((tipo) => lista.some((item) => item.tipo === tipo));
  const filtrosComLancamento = filtrosVisiveis().filter((item) => {
    if (item.id === "todos") return true;
    return lista.some((processo) => correspondeFiltro(processo, item.id));
  });

  useEffect(() => {
    if (tipoAba !== "todos" && !tiposComLancamento.includes(tipoAba)) setTipoAba("todos");
    if (filtro !== "todos" && !filtrosComLancamento.some((item) => item.id === filtro)) setFiltro("todos");
  }, [tipoAba, filtro, tiposComLancamento, filtrosComLancamento]);
  const porTipo = tiposVisiveis.map((tipo) => ({
    rotulo: tipo,
    valor: lista.filter((p) => p.tipo === tipo).length,
  })).filter((item) => item.valor > 0);
  const porStatus = listaCodigos("administrativo").map((status) => ({
    codigo: status,
    rotulo: statusAdminLabel(status),
    valor: lista.filter((p) => p.status === status).length,
  })).filter((item) => item.valor > 0);

  const linhasCi = useMemo(
    () =>
      sequenciaControle(
        lista
          .filter((item) => item.ciNumero != null && item.ciAno != null && daGerenciaAdministrativa(item.ciOrigem))
          .map((item) => ({
            numero: item.ciNumero as number,
            ano: item.ciAno as number,
            referencia: item.referencia,
            processo: rotuloNumero(item.numero, item.numeroAno),
          })),
        [
          ...anotacoesCi,
          ...ciAvulsas
            .filter((item) => !anotacoesCi.some((nota) => nota.ano === item.ano && nota.numero === item.numero))
            .filter((item) => !lista.some((processo) => processo.ciNumero === item.numero && processo.ciAno === item.ano && daGerenciaAdministrativa(processo.ciOrigem)))
            .map((item) => ({ ano: item.ano, numero: item.numero, destino: item.referencia, desativada: false })),
        ],
      ),
    [lista, anotacoesCi, ciAvulsas],
  );
  const linhasParecer = useMemo(
    () =>
      sequenciaControle(
        lista
          .filter((item) => item.parecerNumero != null && item.parecerAno != null)
          .map((item) => ({
            numero: item.parecerNumero as number,
            ano: item.parecerAno as number,
            referencia: item.referencia,
            processo: rotuloNumero(item.numero, item.numeroAno),
          })),
      ),
    [lista],
  );
  const gruposSetores = useMemo(() => {
    const mapa = new Map<string, { numero: number; ano: number; referencia: string; processo: string }[]>();
    for (const item of lista) {
      if (item.ciNumero == null || item.ciAno == null || daGerenciaAdministrativa(item.ciOrigem)) continue;
      const origem = item.ciOrigem.trim() || "Sem origem";
      const atual = mapa.get(origem) ?? [];
      atual.push({
        numero: item.ciNumero,
        ano: item.ciAno,
        referencia: item.referencia,
        processo: rotuloNumero(item.numero, item.numeroAno),
      });
      mapa.set(origem, atual);
    }
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([origem, itens]) => ({
        origem,
        itens: itens.sort((a, b) => b.ano - a.ano || a.numero - b.numero),
      }));
  }, [lista]);

  async function anotarCi(linha: LinhaControle, dados: { destino: string; desativada: boolean }) {
    const destino = dados.destino.trim();
    setAnotacoesCi((atual) => {
      const sem = atual.filter((item) => item.ano !== linha.ano || item.numero !== linha.numero);
      if (!destino && !dados.desativada) return sem;
      return [...sem, { ano: linha.ano, numero: linha.numero, destino, desativada: dados.desativada }];
    });
    try {
      await salvarCiAnotacao({ data: { ano: linha.ano, numero: linha.numero, destino, desativada: dados.desativada } });
    } catch (err) {
      onToast(mensagemErro(err));
      void listarCiAnotacoes().then(setAnotacoesCi).catch(() => undefined);
    }
  }

  function persistir(proximo: ProcessoAdmin[], salvo: ProcessoAdmin | null, apagado: string | null, ok: string) {
    const anterior = listaViva.current;
    const geracao = ++listaGeracao.current;
    listaViva.current = proximo;
    setLista(proximo);
    onToast(ok);
    const equipe = equipeAtual;
    filaPagamento.current = filaPagamento.current
      .catch(() => undefined)
      .then(async () => {
        if (apagado) await apagarAdmin({ data: apagado });
        if (salvo) await salvarAdmin({ data: salvo });
      })
      .catch((err: unknown) => {
        if (listaGeracao.current !== geracao) return;
        ++listaGeracao.current;
        listaViva.current = anterior;
        setLista(anterior);
        onToast(err instanceof Error ? err.message : "Não foi possível gravar.");
        void listarAdmin({ data: equipe })
          .then((frescos) => {
            ++listaGeracao.current;
            listaViva.current = frescos;
            setLista(frescos);
          })
          .catch(() => undefined);
      });
    return true;
  }

  async function salvarForm() {
    const problemas = validar(form);
    setErros(problemas);
    if (problemas.length) return;
    setGuia("lista");
    const nota = form.nota.trim();
    const base = listaViva.current;
    if (editing) {
      const texto = mudancas(editing, form);
      const extra: Andamento[] = [];
      if (texto) extra.push(evento(texto, meuNome));
      if (nota) extra.push(evento(nota, meuNome));
      const atualizado = montar(form, { ...editing, historico: [...editing.historico, ...extra] });
      persistir(
        base.map((item) => (item.id === atualizado.id ? atualizado : item)),
        atualizado,
        null,
        "Processo atualizado",
      );
      return;
    }
    const criado = montar(form, {
      id: crypto.randomUUID(),
      historico: nota
        ? [evento("Lançou o processo administrativo.", meuNome), evento(nota, meuNome)]
        : [evento("Lançou o processo administrativo.", meuNome)],
      equipeId: equipeAtual,
      autorId: user?.id ?? null,
      autorNome: meuNome,
      cotacoes: [],
    });
    persistir([criado, ...base], criado, null, "Processo administrativo lançado");
  }

  function aoDocumentoCotacao(id: string, texto: string) {
    const documento = mascaraDocumento(texto);
    const digitos = documento.replace(/\D/g, "");
    setCotacaoFornecedores((atual) => atual.map((item) => (item.id === id ? { ...item, documento } : item)));
    if (digitos.length !== 14) return;
    void consultarDocumento({ data: { documento: digitos, nascimento: "" } })
      .then((consulta) => {
        if (consulta.tipo !== "cnpj" || !consulta.razaoSocial) return;
        setCotacaoFornecedores((atual) =>
          atual.map((item) => (item.id === id && item.documento.replace(/\D/g, "") === digitos ? { ...item, fornecedor: consulta.razaoSocial } : item)),
        );
      })
      .catch(() => undefined);
  }

  function lancarCotacao() {
    const atual = listaViva.current.find((item) => item.id === cotacaoProcesso);
    if (!atual) {
      onToast("Selecione o processo.");
      return;
    }
    const preenchidas = cotacaoFornecedores.filter((linha) => linha.fornecedor.trim() || linha.documento.trim() || linha.valor.trim());
    if (!preenchidas.length) {
      onToast("Informe ao menos um fornecedor.");
      return;
    }
    const fornecedores = [];
    for (const linha of preenchidas) {
      const fornecedor = linha.fornecedor.trim();
      const digitos = linha.documento.replace(/\D/g, "");
      const valor = reaisParaCentavos(linha.valor);
      if (!fornecedor || (digitos.length !== 11 && digitos.length !== 14) || valor == null || valor <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(linha.data)) {
        onToast("Complete nome, CPF ou CNPJ, data e valor de cada fornecedor.");
        return;
      }
      fornecedores.push({ fornecedor, documento: mascaraDocumento(digitos), valorCentavos: valor, data: linha.data });
    }
    const atualizado: ProcessoAdmin = {
      ...atual,
      cotacoes: [...(atual.cotacoes ?? []), { id: crypto.randomUUID(), descricao: cotacaoDescricao.trim(), fornecedores }],
    };
    persistir(
      listaViva.current.map((item) => (item.id === atualizado.id ? atualizado : item)),
      atualizado,
      null,
      "Cotação vinculada",
    );
    setCotacaoFornecedores(linhasFornecedorCotacao());
    setCotacaoDescricao("");
  }

  function salvarCotacaoEditada(processoId: string, cotacaoId: string, descricao: string, linhas: LinhaFornecedorCotacao[]) {
    const atual = listaViva.current.find((item) => item.id === processoId);
    if (!atual) {
      onToast("Selecione o processo.");
      return false;
    }
    const preenchidas = linhas.filter((linha) => linha.fornecedor.trim() || linha.documento.trim() || linha.valor.trim());
    if (!preenchidas.length) {
      onToast("Informe ao menos um fornecedor.");
      return false;
    }
    const fornecedores = [];
    for (const linha of preenchidas) {
      const fornecedor = linha.fornecedor.trim();
      const digitos = linha.documento.replace(/\D/g, "");
      const valor = reaisParaCentavos(linha.valor);
      if (!fornecedor || (digitos.length !== 11 && digitos.length !== 14) || valor == null || valor <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(linha.data)) {
        onToast("Complete nome, CPF ou CNPJ, data e valor de cada fornecedor.");
        return false;
      }
      fornecedores.push({ fornecedor, documento: mascaraDocumento(digitos), valorCentavos: valor, data: linha.data });
    }
    const origem = listaViva.current.find((item) => (item.cotacoes ?? []).some((cotacao) => cotacao.id === cotacaoId));
    const atualizado: ProcessoAdmin = {
      ...atual,
      cotacoes: (atual.cotacoes ?? []).some((item) => item.id === cotacaoId)
        ? (atual.cotacoes ?? []).map((item) => (item.id === cotacaoId ? { id: item.id, descricao: descricao.trim(), fornecedores } : item))
        : [...(atual.cotacoes ?? []), { id: cotacaoId, descricao: descricao.trim(), fornecedores }],
    };
    const base = origem && origem.id !== atualizado.id
      ? listaViva.current.map((item) => (item.id === origem.id ? { ...item, cotacoes: (item.cotacoes ?? []).filter((cotacao) => cotacao.id !== cotacaoId) } : item))
      : listaViva.current;
    persistir(
      base.map((item) => (item.id === atualizado.id ? atualizado : item)),
      atualizado,
      null,
      "Cotação atualizada",
    );
    if (origem && origem.id !== atualizado.id) {
      const limpa = base.find((item) => item.id === origem.id);
      if (limpa) filaPagamento.current = filaPagamento.current.then(() => salvarAdmin({ data: limpa })).then(() => undefined);
    }
    return true;
  }

  async function registrarAndamento() {
    if (!andamentoId) return;
    const texto = notaAndamento.trim();
    const atual = listaViva.current.find((item) => item.id === andamentoId);
    if (!atual) return;
    const escolhidos = TIPOS_LINK_ANDAMENTO.filter((item) => item.id in linksAndamento && !(item.id === "homologacao" && homologacaoNaAnd));
    const aplicados: { curto: string; url: string; campo: (typeof TIPOS_LINK_ANDAMENTO)[number]["campo"] }[] = [];
    for (const item of escolhidos) {
      const url = normalizarLink(linksAndamento[item.id] ?? "");
      if (!url) {
        onToast((linksAndamento[item.id] ?? "").trim() ? `O ${item.rotulo.toLowerCase()} está inválido.` : `Informe o ${item.rotulo.toLowerCase()}.`);
        return;
      }
      aplicados.push({ curto: item.curto, url, campo: item.campo });
    }
    const simples = tipoSimples(atual.tipo);
    if (!simples && pedePrevisao(statusAndamento) && !novoEncerramento) {
      onToast("Informe a data do prazo.");
      return;
    }
    if (!texto && aplicados.length === 0 && statusAndamento === atual.status && novoEncerramento === (atual.previsaoEtapa ?? "")) return;
    const statusMudou = statusAndamento !== atual.status;
    const atualizado: ProcessoAdmin = { ...atual, status: statusAndamento };
    for (const item of aplicados) atualizado[item.campo] = item.url;
    if (aplicados.some((item) => item.campo === "linkAbertura")) atualizado.linkAberturaNa = false;
    if (aplicados.some((item) => item.campo === "linkHomologacao")) atualizado.linkHomologacaoNa = false;
    if (aplicados.some((item) => item.campo === "linkPncp")) atualizado.linkPncpNa = false;
    if (aplicados.some((item) => item.campo === "linkCancelamento")) atualizado.linkCancelamentoNa = false;
    if (statusMudou && statusAndamento === "cancelado" && !atualizado.linkCancelamento && !atualizado.linkCancelamentoNa) {
      onToast("Informe o link de cancelamento.");
      setLinksAndamento((previo) => ({ ...previo, cancelamento: previo.cancelamento ?? "" }));
      return;
    }
    if (!simples && pedePrevisao(statusAndamento)) {
      atualizado.previsaoEtapa = novoEncerramento;
      atualizado.encerramento = novoEncerramento;
    }
    if (statusMudou && !simples && statusAndamento === "encerrado") {
      if (!novoEncerramento) {
        onToast("Informe a data de encerramento.");
        return;
      }
      atualizado.encerramento = novoEncerramento;
      if (!atual.possuiContrato) {
        const digitos = documentoAnd.replace(/\D/g, "");
        const valor = reaisParaCentavos(valorAnd);
        if (!contratadoAnd.trim()) {
          onToast("Informe o contratado.");
          return;
        }
        if (digitos.length !== 11 && digitos.length !== 14) {
          onToast("Informe o CPF ou o CNPJ.");
          return;
        }
        if (digitos.length === 11 && !nascimentoAnd) {
          onToast("Informe a data de nascimento.");
          return;
        }
        if (valor == null) {
          onToast("Informe o valor da contratação ou aquisição.");
          return;
        }
        atualizado.contratado = contratadoAnd.trim();
        atualizado.documento = documentoAnd.trim();
        atualizado.nascimento = digitos.length === 11 ? nascimentoAnd : null;
        if (permiteDoisContratados(atual.tipo)) {
          const nome2 = contratado2And.trim();
          const doc2 = documento2And.replace(/\D/g, "");
          if (nome2 || documento2And.trim()) {
            if (!nome2) {
              onToast("Informe o segundo contratado ou fornecedor.");
              return;
            }
            if (doc2.length !== 11 && doc2.length !== 14) {
              onToast("Informe o CPF ou o CNPJ do segundo contratado ou fornecedor.");
              return;
            }
            if (doc2.length === 11 && !nascimento2And) {
              onToast("Informe a data de nascimento do segundo contratado.");
              return;
            }
          }
          atualizado.contratado2 = nome2;
          atualizado.documento2 = documento2And.trim();
          atualizado.nascimento2 = doc2.length === 11 ? nascimento2And : null;
        } else {
          atualizado.contratado2 = "";
          atualizado.documento2 = "";
          atualizado.nascimento2 = null;
        }
        atualizado.valorTotalCentavos = valor;
        atualizado.valorMensalCentavos = atual.pagamentoDemanda ? somaPagamentos(atualizado.pagamentos) : null;
        atualizado.possuiContrato = false;
      }
    }
    if (statusMudou && !simples && perfilContratacao(statusAndamento).contratado) {
      const perfil = perfilContratacao(statusAndamento);
      if (perfil.fim) {
        if (!vigenciaInicioAnd || !vigenciaFimAnd) {
          onToast("Informe a vigência do contrato.");
          return;
        }
        const valoresProntos = atual.pagamentoDemanda
          ? atual.valorTotalCentavos != null
          : atual.valorTotalCentavos != null && atual.valorMensalCentavos != null;
        if (!atual.contratado || !valoresProntos) {
          onToast("Complete contratado e valores em Editar antes de mudar para execução.");
          return;
        }
        atualizado.possuiContrato = true;
        atualizado.vigenciaInicio = vigenciaInicioAnd;
        atualizado.vigenciaFim = vigenciaFimAnd;
        atualizado.encerramento = vigenciaFimAnd;
      } else {
        const digitos = documentoAnd.replace(/\D/g, "");
        const valor = reaisParaCentavos(valorAnd);
        if (!contratadoAnd.trim()) {
          onToast("Informe o contratado.");
          return;
        }
        if (digitos.length !== 11 && digitos.length !== 14) {
          onToast("Informe o CPF ou o CNPJ.");
          return;
        }
        if (digitos.length === 11 && !nascimentoAnd) {
          onToast("Informe a data de nascimento.");
          return;
        }
        if (valor == null) {
          onToast("Informe o valor homologado.");
          return;
        }
        if (!atualizado.linkHomologacao && !atualizado.linkHomologacaoNa) {
          if (homologacaoNaAnd) {
            atualizado.linkHomologacao = "";
            atualizado.linkHomologacaoNa = true;
          } else {
            const url = normalizarLink(linksAndamento.homologacao ?? "");
            if (!url) {
              onToast((linksAndamento.homologacao ?? "").trim() ? "O link de homologação está inválido." : "Informe o link de homologação.");
              return;
            }
            atualizado.linkHomologacao = url;
            atualizado.linkHomologacaoNa = false;
          }
        }
        atualizado.contratado = contratadoAnd.trim();
        atualizado.documento = documentoAnd.trim();
        atualizado.nascimento = digitos.length === 11 ? nascimentoAnd : null;
        if (permiteDoisContratados(atual.tipo)) {
          const nome2 = contratado2And.trim();
          const doc2 = documento2And.replace(/\D/g, "");
          if (nome2 || documento2And.trim()) {
            if (!nome2) {
              onToast("Informe o segundo contratado ou fornecedor.");
              return;
            }
            if (doc2.length !== 11 && doc2.length !== 14) {
              onToast("Informe o CPF ou o CNPJ do segundo contratado ou fornecedor.");
              return;
            }
            if (doc2.length === 11 && !nascimento2And) {
              onToast("Informe a data de nascimento do segundo contratado.");
              return;
            }
          }
          atualizado.contratado2 = nome2;
          atualizado.documento2 = documento2And.trim();
          atualizado.nascimento2 = doc2.length === 11 ? nascimento2And : null;
        } else {
          atualizado.contratado2 = "";
          atualizado.documento2 = "";
          atualizado.nascimento2 = null;
        }
        atualizado.valorTotalCentavos = valor;
        atualizado.valorMensalCentavos = atual.pagamentoDemanda ? somaPagamentos(atualizado.pagamentos) : null;
        atualizado.possuiContrato = true;
        atualizado.vigenciaInicio = null;
        atualizado.vigenciaFim = null;
      }
    }
    const fraseLink =
      aplicados.length === 0
        ? ""
        : aplicados.length === 1
          ? `Adicionou o link de ${aplicados[0].curto}.`
          : `Adicionou os links de ${aplicados.slice(0, -1).map((item) => item.curto).join(", ")} e ${aplicados[aplicados.length - 1].curto}.`;
    const frase = [statusMudou ? `Status alterado para ${statusAdminLabel(statusAndamento)}.` : "", texto, fraseLink].filter(Boolean).join(" ");
    atualizado.historico = [
      ...atual.historico,
      evento(frase, meuNome, aplicados.length === 1 ? aplicados[0].url : undefined),
    ];
    persistir(
      listaViva.current.map((item) => (item.id === atualizado.id ? atualizado : item)),
      atualizado,
      null,
      "Andamento registrado",
    );
    setAndamentoId(null);
    setNotaAndamento("");
    setNovoEncerramento("");
    setLinksAndamento({});
    setEscolhaLink(false);
    setPagAndData("");
    setPagAndValor("");
    setPagAndDescricao("");
    setPagAndFornecedor("");
    setOutroValor(false);
  }

  function gravarProcesso(atualizado: ProcessoAdmin, aviso: string) {
    const proximo = listaViva.current.map((item) => (item.id === atualizado.id ? atualizado : item));
    ++listaGeracao.current;
    listaViva.current = proximo;
    setLista(proximo);
    onToast(aviso);
    const equipe = equipeAtual;
    filaPagamento.current = filaPagamento.current
      .catch(() => undefined)
      .then(() => salvarAdmin({ data: atualizado }))
      .catch((err: unknown) => {
        onToast(err instanceof Error ? err.message : "Não foi possível gravar o pagamento.");
        void listarAdmin({ data: equipe })
          .then((frescos) => {
            ++listaGeracao.current;
            listaViva.current = frescos;
            setLista(frescos);
          })
          .catch(() => undefined);
      });
  }

  function lancarPagamento() {
    if (!andamentoId) return;
    const atual = listaViva.current.find((item) => item.id === andamentoId);
    if (!atual || tipoSimples(atual.tipo)) return;
    if (!pagAndData) {
      onToast("Informe a data do pagamento.");
      return;
    }
    const mensalFixo = !atual.pagamentoDemanda && atual.valorMensalCentavos != null;
    const valorNovo = mensalFixo && !outroValor ? atual.valorMensalCentavos : reaisParaCentavos(pagAndValor);
    if (valorNovo == null) {
      onToast(mensalFixo ? "Informe o outro valor do pagamento." : "Informe o valor do pagamento.");
      return;
    }
    const varios = Boolean(atual.contratado.trim() && atual.contratado2.trim());
    if (varios && pagAndFornecedor !== "1" && pagAndFornecedor !== "2") {
      onToast("Vincule o pagamento a um fornecedor.");
      return;
    }
    const fornecedor = pagAndFornecedor === "2" ? 2 : 1;
    const fornecedorNome = fornecedor === 2 ? atual.contratado2.trim() : atual.contratado.trim();
    const descricao = pagAndDescricao.trim();
    const desconto = mensalFixo && atual.retencaoImpostos && atual.retencaoCentavos ? atual.retencaoCentavos : 0;
    if (desconto > valorNovo) {
      onToast("A retenção é maior que o valor do pagamento.");
      return;
    }
    const ultimo = atual.pagamentos.reduce((maior, item, indice) => Math.max(maior, item.numero ?? indice + 1), 0);
    const pagamentos = [
      ...atual.pagamentos,
      {
        id: crypto.randomUUID(),
        data: pagAndData,
        valorCentavos: valorNovo,
        descricao,
        ...(atual.pagamentos.some((item) => item.numero) ? { numero: ultimo + 1 } : {}),
        ...(desconto > 0 ? { descontoCentavos: desconto, ...(atual.retencaoTipo ? { retencaoTipo: atual.retencaoTipo } : {}) } : {}),
        ...(varios ? { fornecedor: fornecedor as 1 | 2, fornecedorNome } : {}),
      },
    ];
    const atualizado: ProcessoAdmin = {
      ...atual,
      pagamentos,
      valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
      historico: [
        ...atual.historico,
        evento(`Lançou pagamento de ${formatarReais(valorNovo)}${varios ? ` para ${fornecedorNome}` : ""}${descricao ? ` (${descricao})` : ""}.`, meuNome),
      ],
    };
    setPagAndData("");
    setPagAndValor("");
    setPagAndDescricao("");
    setPagAndFornecedor("");
    setOutroValor(false);
    gravarProcesso(atualizado, "Pagamento lançado");
  }

  function editarPagamento(processoId: string, pagamentoId: string, data: string, valorTexto: string) {
    const atual = listaViva.current.find((item) => item.id === processoId);
    const anterior = atual?.pagamentos.find((item) => item.id === pagamentoId);
    if (!atual || !anterior) return;
    if (!data) {
      onToast("Informe a data do pagamento.");
      return;
    }
    const valorNovo = reaisParaCentavos(valorTexto);
    if (valorNovo == null) {
      onToast("Informe o valor do pagamento.");
      return;
    }
    if (anterior.descontoCentavos && valorNovo < anterior.descontoCentavos) {
      onToast("O valor não pode ser menor que a retenção.");
      return;
    }
    const pagamentos = atual.pagamentos.map((item) => (item.id === pagamentoId ? { ...item, data, valorCentavos: valorNovo } : item));
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [
          ...atual.historico,
          evento(`Alterou o pagamento de ${formatDate(anterior.data) || "sem data"} para ${formatDate(data)}, no valor de ${formatarReais(valorNovo)}.`, meuNome),
        ],
      },
      "Lançamento alterado",
    );
  }

  function removerPagamento(processoId: string, pagamentoId: string) {
    const atual = listaViva.current.find((item) => item.id === processoId);
    const anterior = atual?.pagamentos.find((item) => item.id === pagamentoId);
    if (!atual || !anterior) return;
    const pagamentos = atual.pagamentos.filter((item) => item.id !== pagamentoId);
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [
          ...atual.historico,
          evento(`Removeu o pagamento de ${formatarReais(anterior.valorCentavos)}.`, meuNome),
        ],
      },
      "Lançamento removido",
    );
  }

  function invalidarNumeroPagamento(processoId: string, pagamentoId: string) {
    const atual = listaViva.current.find((item) => item.id === processoId);
    if (!atual || tipoSimples(atual.tipo)) return;
    const numerados = numerarPagamentos(atual.pagamentos);
    const alvo = numerados.find((item) => item.id === pagamentoId && !item.invalido);
    if (!alvo?.numero) return;
    const corte = alvo.numero;
    const pagamentos = [
      ...numerados.map((item) => (item.numero != null && item.numero >= corte ? { ...item, numero: item.numero + 1 } : item)),
      { id: crypto.randomUUID(), data: "", valorCentavos: 0, descricao: "", numero: corte, invalido: true },
    ];
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [...atual.historico, evento(`Invalidou o número ${corte} dos pagamentos.`, meuNome)],
      },
      "Número invalidado",
    );
  }

  function inverterNumeroPagamento(processoId: string, pagamentoId: string, lado: "cima" | "baixo") {
    const atual = listaViva.current.find((item) => item.id === processoId);
    if (!atual || tipoSimples(atual.tipo)) return;
    const numerados = numerarPagamentos(atual.pagamentos);
    const ordenados = [...numerados].sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
    const indice = ordenados.findIndex((item) => item.id === pagamentoId);
    const vizinho = ordenados[lado === "cima" ? indice - 1 : indice + 1];
    const atualNumero = ordenados[indice]?.numero;
    if (!vizinho?.numero || !atualNumero) return;
    const pagamentos = numerados.map((item) => {
      if (item.id === pagamentoId) return { ...item, numero: vizinho.numero };
      if (item.id === vizinho.id) return { ...item, numero: atualNumero };
      return item;
    });
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [...atual.historico, evento(`Inverteu o número ${atualNumero} com o ${vizinho.numero}.`, meuNome)],
      },
      "Números invertidos",
    );
  }

  function arrastarPagamento(processoId: string, origemId: string, destinoId: string) {
    if (!origemId || origemId === destinoId) return;
    const atual = listaViva.current.find((item) => item.id === processoId);
    if (!atual || tipoSimples(atual.tipo)) return;
    const ordenados = numerarPagamentos(atual.pagamentos).sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
    const de = ordenados.findIndex((item) => item.id === origemId);
    const para = ordenados.findIndex((item) => item.id === destinoId);
    if (de < 0 || para < 0) return;
    const [movido] = ordenados.splice(de, 1);
    ordenados.splice(para, 0, movido);
    const pagamentos = ordenados.map((item, indice) => ({ ...item, numero: indice + 1 }));
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [...atual.historico, evento("Reordenou os pagamentos arrastando.", meuNome)],
      },
      "Ordem atualizada",
    );
  }

  function reordenarPagamento(processoId: string, origemId: string, destinoId: string) {
    if (!origemId || origemId === destinoId) return;
    const atual = listaViva.current.find((item) => item.id === processoId);
    if (!atual) return;
    const pagamentos = [...atual.pagamentos];
    const de = pagamentos.findIndex((item) => item.id === origemId);
    const para = pagamentos.findIndex((item) => item.id === destinoId);
    if (de < 0 || para < 0) return;
    const [movido] = pagamentos.splice(de, 1);
    pagamentos.splice(para, 0, movido);
    gravarProcesso(
      {
        ...atual,
        pagamentos,
        valorMensalCentavos: atual.pagamentoDemanda ? somaPagamentos(pagamentos) : atual.valorMensalCentavos,
        historico: [...atual.historico, evento("Reordenou os pagamentos por demanda.", meuNome)],
      },
      "Ordem atualizada",
    );
  }

  function pagamentoNoPeriodo(item: ProcessoAdmin, inicio: string, fim: string) {
    return item.pagamentoDemanda && item.pagamentos.some((pagamento) => pagamento.data >= inicio && pagamento.data <= fim);
  }

  function gerarRelatorio() {
    const intervalo = intervaloPeriodo(ancora, periodo);
    if (!intervalo) {
      onToast("Escolha um mês de referência.");
      return;
    }
    const itens = lista
      .filter((item) => cruzaPeriodo(item, intervalo.inicio, intervalo.fim) || pagamentoNoPeriodo(item, intervalo.inicio, intervalo.fim))
      .filter((item) => statusRelatorio === "todos" || item.status === statusRelatorio)
      .sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
    setRelatorio({ ...intervalo, itens });
  }

  function gerarPecas() {
    const ano = anoPecas === "todos" ? null : Number(anoPecas);
    const itens = lista
      .filter((item) => item.ciNumero != null || item.parecerNumero != null)
      .filter((item) => ano == null || item.ciAno === ano || item.parecerAno === ano)
      .sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
    setRelatorioPecas({
      rotulo: ano == null ? "todos os anos" : String(ano),
      itens,
    });
  }

  const itensRelatorio = relatorio
    ? lista
        .filter((item) => cruzaPeriodo(item, relatorio.inicio, relatorio.fim) || pagamentoNoPeriodo(item, relatorio.inicio, relatorio.fim))
        .filter((item) => statusRelatorio === "todos" || item.status === statusRelatorio)
        .sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }))
    : [];
  const totalRelatorio = itensRelatorio.reduce((soma, item) => soma + (item.valorTotalCentavos ?? 0), 0);
  const mensalRelatorio = relatorio
    ? itensRelatorio.reduce((soma, item) => soma + (mensalNoRelatorio(item, relatorio.inicio, relatorio.fim) ?? 0), 0)
    : 0;

  const moverPara = useCallback(
    async (id: string, equipeId: string | null) => {
      const atual = lista.find((item) => item.id === id);
      if (!atual || (atual.equipeId ?? null) === equipeId) return;
      try {
        await moverAdmin({ data: { id, equipeId } });
        const frescos = await listarAdmin({ data: equipeAtual });
        setLista(frescos);
        onToast(equipeId ? "Processo movido para a equipe." : "Processo movido para os seus.");
      } catch (err) {
        onToast(mensagemErro(err));
      }
    },
    [equipeAtual, lista, onToast],
  );

  function abrirFormulario() {
    setEditing(null);
    setForm(vazio());
    setErros([]);
    setGuia("lancamento");
  }

  return (
    <SoltarProcessoContext.Provider value={moverPara}>
    <div className={docCheio ? "mt-2" : "mt-4 grid gap-6 md:grid-cols-[16rem_1fr]"}>
      {docCheio ? null : (
      <aside className="flex flex-col gap-4 md:sticky md:top-6 md:self-start">
        {(porTipo.length > 0 || porStatus.length > 0) && (
          <div className="flex flex-col gap-3">
            {porTipo.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Tipo</p>
                <div className="grid grid-cols-2 gap-2">
                  {porTipo.map((item) => (
                    <Resumo key={item.rotulo} valor={item.valor} rotulo={item.rotulo} tom="pine" />
                  ))}
                </div>
              </div>
            )}
            {porStatus.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Status</p>
                <div className="grid grid-cols-2 gap-2">
                  {porStatus.map((item) => (
                    <Resumo key={item.codigo} valor={item.valor} rotulo={item.rotulo} indice={indiceDoStatus(item.codigo)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {children}
      </aside>
      )}

      <section className="min-w-0">
        {docCheio ? null : (
        <div className="mb-4 flex flex-col gap-2 xl:flex-row xl:items-stretch">
          <div className="flex min-w-0 flex-1 flex-wrap gap-2 xl:flex-col xl:flex-nowrap">
            <div className="contents xl:flex xl:gap-2">
              <GuiaBotao ativo={guia === "lista"} onClick={() => setGuia("lista")} className="min-w-fit flex-1 xl:flex-none">
                Lista
              </GuiaBotao>
              <GuiaBotao ativo={guia === "estatisticas"} onClick={() => setGuia("estatisticas")} className="min-w-fit flex-1 xl:flex-none">
                <BarChart3 className="size-4" />
                Estatísticas
              </GuiaBotao>
              <GuiaBotao ativo={guia === "relatorio"} onClick={() => setGuia("relatorio")} className="min-w-fit flex-1 xl:flex-none">
                <FileText className="size-4" />
                Relatório
              </GuiaBotao>
              <GuiaBotao ativo={guia === "documentos"} onClick={() => setGuia("documentos")} className="min-w-fit flex-1 xl:flex-none">
                <Files className="size-4" />
                Documentos
              </GuiaBotao>
              <GuiaBotao ativo={guia === "comunicacoes"} onClick={() => setGuia("comunicacoes")} className="min-w-fit flex-1 xl:flex-none">
                C.I
              </GuiaBotao>
              <GuiaBotao ativo={guia === "setores"} onClick={() => setGuia("setores")} className="min-w-fit flex-1">
                C.I - Setores
              </GuiaBotao>
            </div>
            <div className="contents xl:flex xl:gap-2">
              <GuiaBotao ativo={guia === "pareceres"} onClick={() => setGuia("pareceres")} className="min-w-fit flex-1 xl:flex-none">
                Pareceres do Agente de Contratações
              </GuiaBotao>
              <GuiaBotao ativo={guia === "links"} onClick={() => setGuia("links")} className="min-w-fit flex-1 xl:flex-none">
                <Link2 className="size-4" />
                Links
              </GuiaBotao>
              <GuiaBotao ativo={guia === "lei"} onClick={() => setGuia("lei")} className="min-w-fit flex-1 xl:flex-none">
                <Scale className="size-4" />
                Lei de Licitações
              </GuiaBotao>
              <GuiaBotao ativo={guia === "cnpj"} onClick={() => setGuia("cnpj")} className="min-w-fit flex-1">
                <Search className="size-4" />
                Consulta CPF/CNPJ
              </GuiaBotao>
            </div>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 xl:w-40">
            <button
              type="button"
              onClick={abrirFormulario}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-pine px-3 text-center text-sm font-medium text-sheet xl:h-auto"
            >
              <Plus className="size-4 shrink-0" />
              Novo processo
            </button>
            <button
              type="button"
              onClick={() => {
                setCotacaoProcesso((atual) => atual || lista[0]?.id || "");
                setGuia("cotacoes");
              }}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-pine px-3 text-center text-sm font-medium text-sheet xl:h-auto"
            >
              <CircleDollarSign className="size-4 shrink-0" />
              Cotações
            </button>
          </div>
        </div>
        )}

        {!pronto && guia !== "cnpj" && guia !== "lei" && guia !== "documentos" && guia !== "lancamento" ? (
          <p className="text-sm text-muted">Carregando processos administrativos…</p>
        ) : guia === "lei" ? (
          <LeiLicitacoes />
        ) : guia === "cnpj" ? (
          <PainelConsulta mostrarNascimento />
        ) : guia === "documentos" ? (
          <PainelDocumentos processos={lista} equipes={equipes} onTela={(aberta) => { setDocCheio(aberta); onTelaDocumento?.(aberta); }} />
        ) : guia === "cotacoes" ? (
          <TelaCotacoes
            processos={lista}
            processoId={cotacaoProcesso}
            onProcesso={setCotacaoProcesso}
            descricao={cotacaoDescricao}
            onDescricao={setCotacaoDescricao}
            fornecedores={cotacaoFornecedores}
            onFornecedores={setCotacaoFornecedores}
            onDocumento={aoDocumentoCotacao}
            onLancar={lancarCotacao}
            onSalvar={salvarCotacaoEditada}
          />
        ) : guia === "lancamento" ? null : guia === "estatisticas" ? (
          <GraficoAdmin processos={lista} />
        ) : guia === "comunicacoes" ? (
          <ControlePecas
            titulo="Comunicações Internas"
            nota="Entram só as comunicações feitas pela Gerência Administrativa."
            linhas={linhasCi}
            onAnotar={(linha, dados) => void anotarCi(linha, dados)}
            onAdicionar={(dados) => {
              if (lista.some((item) => item.ciNumero === dados.numero && item.ciAno === dados.ano && daGerenciaAdministrativa(item.ciOrigem))) {
                onToast("Essa comunicação já está em um processo.");
                return;
              }
              const nota = { ano: dados.ano, numero: dados.numero, destino: dados.referencia, desativada: false };
              setAnotacoesCi((atual) => [...atual.filter((item) => item.ano !== dados.ano || item.numero !== dados.numero), nota]);
              void salvarCiAnotacao({ data: nota }).catch((err: unknown) => {
                onToast(mensagemErro(err));
                void listarCiAnotacoes().then(setAnotacoesCi).catch(() => undefined);
              });
            }}
          />
        ) : guia === "setores" ? (
          <ControleSetores grupos={gruposSetores} />
        ) : guia === "pareceres" ? (
          <ControlePecas
            titulo="Pareceres do Agente de Contratações"
            nota="A sequência vai até o último parecer lançado."
            linhas={linhasParecer}
          />
        ) : guia === "links" ? (
          <LinksFaltando
            processos={lista}
            autorNome={meuNome}
            onSalvar={(atualizado) => {
              setLista((atual) => atual.map((item) => (item.id === atualizado.id ? atualizado : item)));
              onToast("Link lançado");
              void salvarAdmin({ data: atualizado }).catch((err: unknown) => {
                onToast(mensagemErro(err));
                void listarAdmin({ data: equipeAtual }).then(setLista).catch(() => undefined);
              });
            }}
          />
        ) : guia === "relatorio" ? (
          <div className="flex flex-col gap-4">
            <div className="no-print flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setModoRelatorio("processos")}
                className={
                  "inline-flex h-10 items-center rounded-full px-4 text-sm font-medium " +
                  (modoRelatorio === "processos" ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink")
                }
              >
                Processos
              </button>
              <button
                type="button"
                onClick={() => setModoRelatorio("pecas")}
                className={
                  "inline-flex h-10 items-center rounded-full px-4 text-sm font-medium " +
                  (modoRelatorio === "pecas" ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink")
                }
              >
                Comunicações e pareceres
              </button>
              <button
                type="button"
                onClick={() => setModoRelatorio("pagamentos")}
                className={
                  "inline-flex h-10 items-center rounded-full px-4 text-sm font-medium " +
                  (modoRelatorio === "pagamentos" ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink")
                }
              >
                Pagamentos
              </button>
            </div>
            {modoRelatorio === "pagamentos" ? (
              <RelatorioPagamentos processos={lista} onInvalidar={invalidarNumeroPagamento} onInverter={inverterNumeroPagamento} onArrastar={arrastarPagamento} />
            ) : modoRelatorio === "pecas" ? (
              <RelatorioPecas
                ano={anoPecas}
                onAno={setAnoPecas}
                relatorio={relatorioPecas}
                onGerar={gerarPecas}
              />
            ) : (
              <>
            <div className="no-print min-w-0 rounded-2xl border border-line bg-sheet p-4">
              <h2 className="font-display text-2xl text-ink">Gerar relatório</h2>
              <p className="mt-1 text-sm text-muted">
                Entram os processos cujo início e prazo cruzam o período. O gráfico acompanha o recorte.
              </p>
              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                <Campo label="Período">
                  <select value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoRelatorio)} className={inputCls}>
                    <option value="mensal">Mensal</option>
                    <option value="trimestral">Trimestral</option>
                    <option value="semestral">Semestral</option>
                    <option value="anual">Anual</option>
                  </select>
                </Campo>
                <Campo label="Mês de referência">
                  <CampoMes value={ancora} onChange={setAncora} />
                </Campo>
                <Campo label="Situação">
                  <select
                    value={statusRelatorio}
                    onChange={(e) => setStatusRelatorio(e.target.value as StatusRelatorio)}
                    className={inputCls}
                  >
                    <option value="todos">Todos</option>
                    {listaCodigos("administrativo").map((status) => (
                      <option key={status} value={status}>
                        {statusAdminLabel(status)}
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
              <button
                type="button"
                onClick={gerarRelatorio}
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-pine px-4 text-sm font-medium text-sheet"
              >
                <FileText className="size-4" />
                Gerar relatório
              </button>
            </div>

            {relatorio && (
              <article className="relatorio-folha rounded-2xl border border-line bg-sheet p-4 md:p-6">
                <Timbrado />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-pine">Processos administrativos</p>
                    <h2 className="font-display text-2xl text-ink sm:text-3xl">Relatório · {relatorio.rotulo}</h2>
                    <p className="mt-1 text-sm text-muted">
                      {formatDate(relatorio.inicio)} a {formatDate(relatorio.fim)} ·{" "}
                      {statusRelatorio === "todos" ? "todas as situações" : statusAdminLabel(statusRelatorio).toLowerCase()} ·{" "}
                      {itensRelatorio.length} {itensRelatorio.length === 1 ? "processo" : "processos"}
                    </p>
                  </div>
                  <BotaoRelatorio />
                </div>
                <p className="mt-3 text-sm text-ink">
                  Valor total no recorte: {formatarReais(totalRelatorio || null)} · mensal:{" "}
                  {formatarReais(mensalRelatorio || null)}
                </p>
                <div className="mt-4">
                  <GraficoAdmin processos={itensRelatorio} />
                </div>
                {itensRelatorio.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">Nenhum processo neste período.</p>
                ) : (
                  <>
                    <ul className="relatorio-cards mt-4 flex flex-col gap-3 md:hidden">
                      {itensRelatorio.map((item) => (
                        <CartaoProcesso key={item.id} item={item} mensal={relatorio ? mensalNoRelatorio(item, relatorio.inicio, relatorio.fim) : item.valorMensalCentavos} />
                      ))}
                    </ul>
                    <div className="relatorio-tabela-wrap mt-4 hidden md:block">
                    <table className="relatorio-tabela w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-line text-xs text-muted">
                          <th className="py-2 pr-3 font-medium">Número</th>
                          <th className="py-2 pr-3 font-medium">Referência</th>
                          <th className="py-2 pr-3 font-medium">Tipo</th>
                          <th className="py-2 pr-3 font-medium">Situação</th>
                          <th className="py-2 pr-3 font-medium">Prazo</th>
                          <th className="py-2 pr-3 font-medium">Contratado</th>
                          <th className="py-2 font-medium">Valores</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itensRelatorio.map((item) => (
                          <tr key={item.id} className="border-b border-line align-top">
                            <td className="col-fixa py-2 pr-3 font-medium text-ink">{rotuloNumero(item.numero, item.numeroAno)}</td>
                            <td className="py-2 pr-3 text-ink">{item.referencia || "—"}</td>
                            <td className="py-2 pr-3 text-ink">{rotuloTipo(item.tipo, item.tipoNumero, item.tipoAno)}</td>
                            <td className="col-fixa py-2 pr-3 text-ink">{statusAdminLabel(item.status)}</td>
                            <td className="col-fixa py-2 pr-3 text-ink">{marcoAdmin(item).data ? formatDate(marcoAdmin(item).data as string) : "—"}</td>
                            <td className="py-2 pr-3 text-ink">
                              {item.contratado ? (
                                <>
                                  {item.contratado}
                                  {item.documento ? <span className="block text-xs text-muted">{item.documento}</span> : null}
                                  {item.contratado2 ? (
                                    <span className="mt-1 block">
                                      {item.contratado2}
                                      {item.documento2 ? <span className="block text-xs text-muted">{item.documento2}</span> : null}
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="col-fixa py-2 text-ink">
                              {item.valorTotalCentavos != null ? formatarReais(item.valorTotalCentavos) : "—"}
                              {(() => {
                                const mensal = relatorio ? mensalNoRelatorio(item, relatorio.inicio, relatorio.fim) : item.valorMensalCentavos;
                                return mensal != null ? <span className="block text-xs text-muted">{formatarReais(mensal)} / mês</span> : null;
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  </>
                )}
                <TimbradoRodape />
              </article>
            )}
              </>
            )}
          </div>
        ) : (
          <>
            {atencao.length > 0 && (
              <div role="status" className="mb-4 rounded-2xl border border-line bg-sheet p-4">
                <p className="text-sm font-medium text-ink">
                  {atencao.length === 1 ? "1 prazo precisa de atenção" : `${atencao.length} prazos precisam de atenção`}
                </p>
                <ul className="mt-3 flex flex-col gap-2">
                  {atencao.slice(0, 4).map((item) => (
                    <li key={item.id} className="text-sm">
                      <span className="font-medium text-ink">{rotuloNumero(item.numero, item.numeroAno)}</span>
                      <span className="text-pine"> · {rotuloTipo(item.tipo, item.tipoNumero, item.tipoAno)}</span>
                      <span className="block text-justify text-ink">{item.objeto}</span>
                      <span className="text-muted">{prazoAdminLabel(item)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-col gap-3">
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Aba ativo={tipoAba === "todos"} onClick={() => setTipoAba("todos")}>
                  Todos
                </Aba>
                {tiposComLancamento.map((tipo) => (
                  <Aba key={tipo} ativo={tipoAba === tipo} onClick={() => setTipoAba(tipo)}>
                    {tipo}
                  </Aba>
                ))}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {filtrosComLancamento.map((item) => (
                  <Aba key={item.id} ativo={filtro === item.id} ink onClick={() => setFiltro(item.id)}>
                    {item.label}
                  </Aba>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar número, CI, parecer, objeto ou referência"
                  className="campo-busca h-11 w-full rounded-xl border border-line px-3 text-sm text-ink placeholder:text-muted"
                />
                <label className="flex items-center gap-2 text-sm text-muted">
                  Ordenar
                  <select
                    value={ordemCampo}
                    onChange={(e) => setOrdemCampo(e.target.value as OrdemAdmin)}
                    className="h-10 rounded-full border border-line bg-sheet px-3 text-sm text-ink"
                  >
                    <option value="numero">Número</option>
                    <option value="tipo">Tipo</option>
                    <option value="encerramento">Prazo</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setOrdemDir((dir) => (dir === "asc" ? "desc" : "asc"))}
                  className="h-10 rounded-full border border-line bg-sheet px-3 text-sm font-medium text-ink"
                >
                  {ordemDir === "asc" ? "Crescente" : "Decrescente"}
                </button>
              </div>
            </div>

            {filtrados.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-line bg-sheet px-6 py-12 text-center">
                <p className="font-display text-2xl text-ink">Nenhum processo administrativo</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
                  {lista.length === 0
                    ? "Lance o primeiro com número, status e a data da etapa."
                    : "Nada corresponde a este filtro ou à busca."}
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
                {daParte.map((item) => (
                  <CardAdmin
                    key={item.id}
                    processo={item}
                    processos={lista}
                    equipes={equipes}
                    onMover={moverPara}
                    onEditar={() => {
                      setEditing(item);
                      setForm(doProcesso(item));
                      setErros([]);
                      setGuia("lancamento");
                    }}
                    onAndamento={() => {
                      setAndamentoId(item.id);
                      setNotaAndamento("");
                      setStatusAndamento(item.status);
                      setNovoEncerramento(item.status === "encerrado" ? item.encerramento : item.previsaoEtapa ?? "");
                      setVigenciaInicioAnd(item.vigenciaInicio ?? item.dataInicio);
                      setVigenciaFimAnd(item.vigenciaFim ?? "");
                      setContratadoAnd(item.contratado ?? "");
                      setDocumentoAnd(item.documento ?? "");
                      setNascimentoAnd(item.nascimento ?? "");
                      setContratado2And(item.contratado2 ?? "");
                      setDocumento2And(item.documento2 ?? "");
                      setNascimento2And(item.nascimento2 ?? "");
                      setValorAnd(centavosParaCampo(item.valorTotalCentavos));
                      setLinksAndamento({});
                      setHomologacaoNaAnd(item.linkHomologacaoNa);
                      setEscolhaLink(false);
                      setPagAndData("");
                      setPagAndValor("");
                      setPagAndDescricao("");
                      setPagAndFornecedor("");
                      setOutroValor(false);
                    }}
                    onExcluir={() => setDeleteId(item.id)}
                  />
                ))}
              </ul>
            )}
            {filtrados.length > porParte && (
              <nav className="mt-4 flex flex-col items-center gap-3" aria-label="Páginas da lista">
                <p className="text-sm text-muted">
                  {parteAtual + 1} de {totalPartes}
                  <span> · {filtrados.length} processos</span>
                </p>
                <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
                  {Array.from({ length: totalPartes }, (_, indice) => (
                    <button
                      key={indice}
                      type="button"
                      onClick={() => setParte(indice)}
                      aria-current={indice === parteAtual ? "page" : undefined}
                      className={
                        "grid size-10 shrink-0 place-items-center rounded-full text-sm font-medium " +
                        (indice === parteAtual ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink")
                      }
                    >
                      {indice + 1}
                    </button>
                  ))}
                </div>
              </nav>
            )}
          </>
        )}
        {guia === "lancamento" ? (
          <div className="rounded-2xl border border-line bg-sheet">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-2xl text-ink">
                  {editing ? "Editar processo administrativo" : "Lançar processo administrativo"}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Inclui comunicação interna, parecer do agente de contratações e, se houver, o contrato.
                </p>
              </div>
              <button type="button" onClick={() => setGuia("lista")} className="grid size-10 place-items-center rounded-lg text-muted" aria-label="Fechar">
                <X className="size-4" />
              </button>
            </div>
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                void salvarForm();
              }}
            >
              <div className="flex flex-col gap-3 overflow-y-auto px-5 py-4">
                <Campo label="Tipo">
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value as Modalidade })}
                    className={inputCls}
                  >
                    {tiposVisiveis.map((tipo) => (
                      <option key={tipo}>{tipo}</option>
                    ))}
                  </select>
                </Campo>
                <Campo label="Status">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as StatusAdmin })}
                    className={inputCls}
                  >
                    {listaCodigos("administrativo").map((status) => (
                      <option key={status} value={status}>
                        {statusAdminLabel(status).toUpperCase()}
                      </option>
                    ))}
                  </select>
                </Campo>
                {(tipoSimples(form.tipo)) ? (
                  <>
                    <PecaCampos
                      titulo="Número do processo"
                      numero={form.numero}
                      ano={form.numeroAno}
                      onNumero={(numero) => setForm({ ...form, numero })}
                      onAno={(numeroAno) => setForm({ ...form, numeroAno })}
                      rotulo={(numero, ano) => rotuloNumero(String(numero), ano)}
                    />
                    <Campo label="Referência">
                      <input
                        value={form.referencia}
                        onChange={(e) => setForm({ ...form, referencia: e.target.value })}
                        className={inputCls}
                        placeholder="PA, contrato ou memorando"
                        required
                      />
                    </Campo>
                    <Campo label="Objeto">
                      <input
                        value={form.objeto}
                        onChange={(e) => setForm({ ...form, objeto: e.target.value })}
                        className={inputCls}
                        placeholder="O que será registrado"
                        required
                      />
                    </Campo>
                    <PecaCampos
                      titulo="Comunicação interna"
                      numero={form.ciNumero}
                      ano={form.ciAno}
                      onNumero={(ciNumero) => setForm({ ...form, ciNumero })}
                      onAno={(ciAno) => setForm({ ...form, ciAno })}
                      obrigatorio
                    />
                    <Campo label="De onde veio a comunicação interna">
                      <input
                        value={form.ciOrigem}
                        onChange={(e) => setForm({ ...form, ciOrigem: e.target.value })}
                        className={inputCls}
                        placeholder="Secretaria, gabinete ou setor"
                        required
                      />
                    </Campo>
                    <CamposLinks form={form} onChange={setForm} />
                    {form.tipo === "Doação" && (
                      <PecaCampos
                        titulo="Número do tipo"
                        numero={form.tipoNumero}
                        ano={form.tipoAno}
                        onNumero={(tipoNumero) => setForm({ ...form, tipoNumero })}
                        onAno={(tipoAno) => setForm({ ...form, tipoAno })}
                        rotulo={(numero, ano) => rotuloTipo(form.tipo, numero, ano)}
                        obrigatorio
                      />
                    )}
                    {form.status !== "execucao" && form.status !== "encerrado" && (
                      <Campo label="Valor estimado (opcional)">
                        <input
                          value={form.valorEstimado}
                          onChange={(e) => setForm({ ...form, valorEstimado: mascaraReais(e.target.value) })}
                          className={inputCls}
                          inputMode="decimal"
                          placeholder="Opcional"
                          autoComplete="off"
                        />
                      </Campo>
                    )}
                  </>
                ) : (
                <>
                <PecaCampos
                  titulo="Número do processo"
                  numero={form.numero}
                  ano={form.numeroAno}
                  onNumero={(numero) => setForm({ ...form, numero })}
                  onAno={(numeroAno) => setForm({ ...form, numeroAno })}
                  rotulo={(numero, ano) => rotuloNumero(String(numero), ano)}
                />
                <Campo label="Referência">
                  <input
                    value={form.referencia}
                    onChange={(e) => setForm({ ...form, referencia: e.target.value })}
                    className={inputCls}
                    placeholder="PA, contrato ou memorando"
                  />
                </Campo>
                <Campo label="Objeto">
                  <input
                    value={form.objeto}
                    onChange={(e) => setForm({ ...form, objeto: e.target.value })}
                    className={inputCls}
                    placeholder="O que será contratado ou comprado"
                    required={form.status !== "cancelado"}
                  />
                </Campo>
                <PecaCampos
                  titulo="Comunicação interna"
                  numero={form.ciNumero}
                  ano={form.ciAno}
                  onNumero={(ciNumero) => setForm({ ...form, ciNumero })}
                  onAno={(ciAno) => setForm({ ...form, ciAno })}
                  obrigatorio
                />
                <Campo label="De onde veio a comunicação interna">
                  <input
                    value={form.ciOrigem}
                    onChange={(e) => setForm({ ...form, ciOrigem: e.target.value })}
                    className={inputCls}
                    placeholder="Secretaria, gabinete ou setor"
                    required
                  />
                </Campo>
                <CamposLinks form={form} onChange={setForm} />
                <PecaCampos
                  titulo="Parecer do agente de contratações"
                  numero={form.parecerNumero}
                  ano={form.parecerAno}
                  onNumero={(parecerNumero) => setForm({ ...form, parecerNumero, parecerNa: false })}
                  onAno={(parecerAno) => setForm({ ...form, parecerAno })}
                  obrigatorio={form.status !== "cancelado" && !form.parecerNa}
                  na={form.parecerNa}
                  onNa={(parecerNa) => setForm({ ...form, parecerNa })}
                />
                <PecaCampos
                  titulo="Número do tipo"
                  numero={form.tipoNumero}
                  ano={form.tipoAno}
                  onNumero={(tipoNumero) => setForm({ ...form, tipoNumero })}
                  onAno={(tipoAno) => setForm({ ...form, tipoAno })}
                  rotulo={(numero, ano) => rotuloTipo(form.tipo, numero, ano)}
                  obrigatorio
                />
                <Campo label="Data de início">
                  <input type="date" value={form.dataInicio} onChange={(e) => setForm({ ...form, dataInicio: e.target.value })} className={inputCls} required />
                </Campo>
                {form.status === "cancelado" && (
                  <p className="text-sm text-muted">No cancelamento, o número do processo, o número do tipo, a comunicação interna, a origem, a data de início e o link de cancelamento são obrigatórios.</p>
                )}
                {pedePrevisao(form.status) && (
                  <Campo label="Data do prazo">
                    <input type="date" value={form.previsao} onChange={(e) => setForm({ ...form, previsao: e.target.value })} className={inputCls} required />
                  </Campo>
                )}
                {form.status === "encerrado" && (
                  <Campo label="Data de encerramento">
                    <input type="date" value={form.encerramento} onChange={(e) => setForm({ ...form, encerramento: e.target.value })} className={inputCls} required />
                  </Campo>
                )}
                {form.status !== "encerrado" && form.status !== "cancelado" && (
                <Campo label={perfilContratacao(form.status).fim ? "Avisar dias antes do fim da vigência" : pedePrevisao(form.status) ? "Avisar dias antes do prazo" : "Avisar dias antes da previsão"}>
                  <select
                    value={form.alertaDias}
                    onChange={(e) => setForm({ ...form, alertaDias: Number(e.target.value) })}
                    className={inputCls}
                  >
                    {ALERTAS.map((dias) => (
                      <option key={dias} value={dias}>
                        {dias === 1 ? "1 dia" : `${dias} dias`}
                      </option>
                    ))}
                  </select>
                </Campo>
                )}
                {form.status !== "execucao" && form.status !== "encerrado" && !perfilContratacao(form.status).contratado && !form.pagamentoDemanda && (
                  <Campo label="Valor estimado (opcional)">
                    <input
                      value={form.valorEstimado}
                      onChange={(e) => setForm({ ...form, valorEstimado: mascaraReais(e.target.value) })}
                      className={inputCls}
                      inputMode="decimal"
                      placeholder="Opcional"
                      autoComplete="off"
                    />
                  </Campo>
                )}
                {form.status === "encerrado" && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3">
                    <p className="text-sm text-muted">Este processo não continua. Informe quem foi contratado e o valor da contratação ou aquisição.</p>
                    <Campo label="Contratado ou fornecedor">
                      <input
                        value={form.contratado}
                        onChange={(e) => setForm({ ...form, contratado: e.target.value })}
                        className={inputCls}
                        placeholder="Nome ou razão social"
                        required
                      />
                    </Campo>
                    <Campo label="CPF ou CNPJ">
                      <DocumentoComConsulta
                        value={form.documento}
                        nascimento={form.nascimento}
                        onChange={(documento) => setForm({ ...form, documento, nascimento: documento.replace(/\D/g, "").length === 11 ? form.nascimento : "" })}
                        placeholder="000.000.000-00"
                        required
                      />
                    </Campo>
                    {form.documento.replace(/\D/g, "").length === 11 && (
                      <Campo label="Data de nascimento">
                        <input type="date" value={form.nascimento} onChange={(e) => setForm({ ...form, nascimento: e.target.value })} className={inputCls} required autoComplete="off" />
                      </Campo>
                    )}
                    {permiteDoisContratados(form.tipo) && (
                      <SegundoContratado
                        nome={form.contratado2}
                        documento={form.documento2}
                        nascimento={form.nascimento2}
                        onChange={(contratado2, documento2, nascimento2) => setForm({ ...form, contratado2, documento2, nascimento2 })}
                      />
                    )}
                    <Campo label="Valor da contratação ou aquisição">
                      <input
                        value={form.valorTotal}
                        onChange={(e) => setForm({ ...form, valorTotal: mascaraReais(e.target.value) })}
                        className={inputCls}
                        inputMode="decimal"
                        placeholder="0,00"
                        required
                      />
                    </Campo>
                  </div>
                )}
                {perfilContratacao(form.status).contratado && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3">
                    <p className="text-sm text-muted">{perfilContratacao(form.status).fim ? "A execução inclui o contrato. O aviso conta do fim da vigência." : "Informe a contratada. Este status não tem data de finalização."}</p>
                    {perfilContratacao(form.status).fim && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Campo label="Vigência — início">
                        <input type="date" value={form.vigenciaInicio} onChange={(e) => setForm({ ...form, vigenciaInicio: e.target.value })} className={inputCls} required />
                      </Campo>
                      <Campo label="Vigência — fim">
                        <input type="date" value={form.vigenciaFim} onChange={(e) => setForm({ ...form, vigenciaFim: e.target.value })} className={inputCls} required />
                      </Campo>
                    </div>
                    )}
                    <Campo label="Contratado ou fornecedor">
                      <input
                        value={form.contratado}
                        onChange={(e) => setForm({ ...form, contratado: e.target.value })}
                        className={inputCls}
                        placeholder="Nome ou razão social"
                        required
                      />
                    </Campo>
                    <Campo label="CPF ou CNPJ">
                      <DocumentoComConsulta
                        value={form.documento}
                        nascimento={form.nascimento}
                        onChange={(documento) => setForm({ ...form, documento, nascimento: documento.replace(/\D/g, "").length === 11 ? form.nascimento : "" })}
                        placeholder="000.000.000-00"
                      />
                    </Campo>
                    {form.documento.replace(/\D/g, "").length === 11 && (
                      <Campo label="Data de nascimento">
                        <input type="date" value={form.nascimento} onChange={(e) => setForm({ ...form, nascimento: e.target.value })} className={inputCls} required autoComplete="off" />
                      </Campo>
                    )}
                    {permiteDoisContratados(form.tipo) && (
                      <SegundoContratado
                        nome={form.contratado2}
                        documento={form.documento2}
                        nascimento={form.nascimento2}
                        onChange={(contratado2, documento2, nascimento2) => setForm({ ...form, contratado2, documento2, nascimento2 })}
                      />
                    )}
                    <div className={form.pagamentoDemanda || !perfilContratacao(form.status).fim ? "" : "grid gap-3 sm:grid-cols-2"}>
                      <Campo label={perfilContratacao(form.status).fim ? "Valor anual" : "Valor Homologado"}>
                        <input
                          value={form.valorTotal}
                          onChange={(e) => setForm({ ...form, valorTotal: mascaraReais(e.target.value) })}
                          className={inputCls}
                          inputMode="decimal"
                          placeholder="0,00"
                          required
                        />
                      </Campo>
                      {perfilContratacao(form.status).fim && !form.pagamentoDemanda && (
                        <Campo label="Valor mensal">
                          <input
                            value={form.valorMensal}
                            onChange={(e) => setForm({ ...form, valorMensal: mascaraReais(e.target.value) })}
                            className={inputCls}
                            inputMode="decimal"
                            placeholder="0,00"
                            required
                          />
                        </Campo>
                      )}
                    </div>
                    {form.pagamentoDemanda && perfilContratacao(form.status).fim && (
                      <p className="text-sm text-muted">O valor mensal passa a ser a soma dos pagamentos lançados no andamento.</p>
                    )}
                  </div>
                )}
                {form.status !== "cancelado" && <PagamentoPorDemanda form={form} onChange={setForm} />}
                {form.status !== "cancelado" && (
                  <div className="rounded-2xl border border-line bg-paper p-3">
                    <label className="flex items-start gap-2 text-sm font-medium text-ink">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={form.retencaoImpostos}
                        onChange={(evento) => setForm({ ...form, retencaoImpostos: evento.target.checked, retencao: evento.target.checked ? form.retencao : "", retencaoTipo: evento.target.checked ? form.retencaoTipo : "" })}
                      />
                      <span>
                        Retenção de impostos
                        <span className="mt-1 block font-normal text-muted">Marcada, cada pagamento mensal desconta este valor. O relatório mostra o bruto, o desconto e o líquido.</span>
                      </span>
                    </label>
                    {form.retencaoImpostos && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Campo label="Tipo da retenção">
                          <select value={form.retencaoTipo} onChange={(evento) => setForm({ ...form, retencaoTipo: evento.target.value })} className={inputCls} required>
                            <option value="">Selecione</option>
                            {RETENCOES.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.rotulo}
                              </option>
                            ))}
                          </select>
                        </Campo>
                        <Campo label="Valor da retenção">
                          <input
                            value={form.retencao}
                            onChange={(evento) => setForm({ ...form, retencao: mascaraReais(evento.target.value) })}
                            className={inputCls}
                            inputMode="decimal"
                            placeholder="0,00"
                            required
                          />
                        </Campo>
                      </div>
                    )}
                  </div>
                )}
                <Campo label="Nota do lançamento">
                  <textarea
                    value={form.nota}
                    onChange={(e) => setForm({ ...form, nota: e.target.value })}
                    className="min-h-20 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                </Campo>
                </>
                )}
              </div>
              <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
                {erros.length > 0 && (
                  <ul className="rounded-xl bg-seal-soft px-3 py-2 text-sm text-seal">
                    {erros.map((erro) => (
                      <li key={erro}>{erro}</li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                <button type="button" onClick={() => setGuia("lista")} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-line text-sm font-medium">
                  Cancelar
                </button>
                <button type="submit" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-pine text-sm font-medium text-sheet">
                  <Plus className="size-4" />
                  Salvar
                </button>
                </div>
              </div>
            </form>
          </div>
        ) : null}
      </section>

      <Dialog.Root
        open={andamentoId !== null}
        onOpenChange={(open) => {
          if (open) return;
          setAndamentoId(null);
          setLinksAndamento({});
          setHomologacaoNaAnd(false);
          setEscolhaLink(false);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-10 bg-ink/40" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-10 max-h-[90vh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2">
            <Dialog.Title className="font-display text-2xl text-ink">Andamento</Dialog.Title>
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void registrarAndamento();
              }}
              onKeyDown={(e) => {
                if (e.key !== "Shift" || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
                const campo = (e.target as HTMLElement).closest("input, textarea") as HTMLInputElement | HTMLTextAreaElement | null;
                if (campo?.tagName === "TEXTAREA") return;
                if (campo instanceof HTMLInputElement && (campo.type === "url" || campo.placeholder === "Opcional")) return;
                if (lista.find((item) => item.id === andamentoId && tipoSimples(item.tipo))) return;
                e.preventDefault();
                void lancarPagamento();
              }}
            >
              <Campo label="Status">
                <select
                  value={statusAndamento}
                  onChange={(e) => setStatusAndamento(e.target.value as StatusAdmin)}
                  className={inputCls}
                >
                  {listaCodigos("administrativo").map((status) => (
                    <option key={status} value={status}>{statusAdminLabel(status)}</option>
                  ))}
                </select>
              </Campo>
              <Campo label="O que aconteceu">
                <textarea
                  value={notaAndamento}
                  onChange={(e) => setNotaAndamento(e.target.value)}
                  className="min-h-24 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
                />
              </Campo>
              {TIPOS_LINK_ANDAMENTO.filter((item) => item.id in linksAndamento).map((item) => (
                <Campo key={item.id} label={item.rotulo}>
                  <input
                    type="url"
                    inputMode="url"
                    value={linksAndamento[item.id] ?? ""}
                    onChange={(e) => setLinksAndamento({ ...linksAndamento, [item.id]: e.target.value })}
                    className={inputCls}
                    placeholder="https://"
                  />
                </Campo>
              ))}
              <button
                type="button"
                onClick={() => setEscolhaLink(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-ink"
              >
                <Link2 className="size-4" />
                Adicionar link
              </button>
              {lista.find((item) => item.id === andamentoId && !tipoSimples(item.tipo)) && (
                <div
                  className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    void lancarPagamento();
                  }}
                >
                  <p className="text-sm font-medium text-ink">Lançar pagamento</p>
                  {(lista.find((item) => item.id === andamentoId)?.pagamentos.some((item) => !item.invalido) ?? false) && (
                    <ListaPagamentos
                      pagamentos={(lista.find((item) => item.id === andamentoId)?.pagamentos ?? []).filter((item) => !item.invalido)}
                      onSalvar={(pagamentoId, data, valor) => editarPagamento(andamentoId ?? "", pagamentoId, data, valor)}
                      onRemover={(pagamentoId) => removerPagamento(andamentoId ?? "", pagamentoId)}
                      onReordenar={(origemId, destinoId) => reordenarPagamento(andamentoId ?? "", origemId, destinoId)}
                    />
                  )}
                  <Campo label="Data do pagamento">
                    <input type="date" value={pagAndData} onChange={(e) => setPagAndData(e.target.value)} className={inputCls} />
                  </Campo>
                  {(() => {
                    const processo = lista.find((item) => item.id === andamentoId);
                    if (!processo?.contratado.trim() || !processo.contratado2.trim()) return null;
                    return (
                      <Campo label="Fornecedor">
                        <select
                          value={pagAndFornecedor}
                          onChange={(evento) => setPagAndFornecedor(evento.target.value === "2" ? "2" : evento.target.value === "1" ? "1" : "")}
                          className={inputCls}
                          required
                        >
                          <option value="">Selecione</option>
                          <option value="1">{processo.contratado}</option>
                          <option value="2">{processo.contratado2}</option>
                        </select>
                      </Campo>
                    );
                  })()}
                  {(() => {
                    const processo = lista.find((item) => item.id === andamentoId);
                    const mensal = Boolean(processo && !processo.pagamentoDemanda && processo.valorMensalCentavos != null);
                    if (!mensal) {
                      return (
                        <>
                          <Campo label="Valor">
                            <input value={pagAndValor} onChange={(e) => setPagAndValor(mascaraReais(e.target.value))} className={inputCls} inputMode="decimal" placeholder="0,00" />
                          </Campo>
                          <Campo label="Descrição">
                            <input value={pagAndDescricao} onChange={(e) => setPagAndDescricao(e.target.value)} className={inputCls} placeholder="Opcional" />
                          </Campo>
                        </>
                      );
                    }
                    return (
                      <>
                        <label className="flex items-center gap-2 text-sm text-ink">
                          <input
                            type="checkbox"
                            checked={outroValor}
                            onChange={(evento) => {
                              setOutroValor(evento.target.checked);
                              if (!evento.target.checked) setPagAndValor("");
                            }}
                            className="size-4 accent-pine"
                          />
                          Outro valor
                        </label>
                        {outroValor ? (
                          <Campo label="Valor">
                            <input value={pagAndValor} onChange={(e) => setPagAndValor(mascaraReais(e.target.value))} className={inputCls} inputMode="decimal" placeholder="0,00" />
                          </Campo>
                        ) : (
                          <p className="text-sm text-muted">Valor do pagamento: {formatarReais(processo?.valorMensalCentavos ?? null)}</p>
                        )}
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => void lancarPagamento()}
                    className="inline-flex h-11 items-center justify-center rounded-xl bg-pine text-sm font-medium text-sheet"
                  >
                    Lançar pagamento
                  </button>
                </div>
              )}
              {(() => {
                const atual = lista.find((item) => item.id === andamentoId);
                const simples = atual ? tipoSimples(atual.tipo) : false;
                const mudou = statusAndamento !== atual?.status;
                if (simples) return null;
                if (mudou && perfilContratacao(statusAndamento).fim) {
                  return (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Campo label="Vigência — início">
                        <input type="date" value={vigenciaInicioAnd} onChange={(e) => setVigenciaInicioAnd(e.target.value)} className={inputCls} required />
                      </Campo>
                      <Campo label="Vigência — fim">
                        <input type="date" value={vigenciaFimAnd} onChange={(e) => setVigenciaFimAnd(e.target.value)} className={inputCls} required />
                      </Campo>
                    </div>
                  );
                }
                if (mudou && perfilContratacao(statusAndamento).contratado && !perfilContratacao(statusAndamento).fim) {
                  return (
                    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3">
                      <Campo label="Contratado ou fornecedor">
                        <input value={contratadoAnd} onChange={(e) => setContratadoAnd(e.target.value)} className={inputCls} placeholder="Nome ou razão social" required />
                      </Campo>
                      <Campo label="CPF ou CNPJ">
                        <DocumentoComConsulta
                          value={documentoAnd}
                          nascimento={nascimentoAnd}
                          onChange={(documento) => {
                            setDocumentoAnd(documento);
                            if (documento.replace(/\D/g, "").length !== 11) setNascimentoAnd("");
                          }}
                          placeholder="000.000.000-00"
                          required
                        />
                      </Campo>
                      {documentoAnd.replace(/\D/g, "").length === 11 && (
                        <Campo label="Data de nascimento">
                          <input type="date" value={nascimentoAnd} onChange={(e) => setNascimentoAnd(e.target.value)} className={inputCls} required autoComplete="off" />
                        </Campo>
                      )}
                      {atual && permiteDoisContratados(atual.tipo) && (
                        <SegundoContratado
                          nome={contratado2And}
                          documento={documento2And}
                          nascimento={nascimento2And}
                          onChange={(nome, documento, nascimento) => {
                            setContratado2And(nome);
                            setDocumento2And(documento);
                            setNascimento2And(nascimento);
                          }}
                        />
                      )}
                      <Campo label="Valor Homologado">
                        <input value={valorAnd} onChange={(e) => setValorAnd(mascaraReais(e.target.value))} className={inputCls} inputMode="decimal" placeholder="0,00" required />
                      </Campo>
                      {atual && !atual.linkHomologacao && !atual.linkHomologacaoNa && (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-ink">Link de homologação</span>
                            <label className="flex items-center gap-2 text-sm font-medium text-ink">
                              <input
                                type="checkbox"
                                checked={homologacaoNaAnd}
                                onChange={(evento) => {
                                  setHomologacaoNaAnd(evento.target.checked);
                                  if (evento.target.checked) setLinksAndamento({ ...linksAndamento, homologacao: "" });
                                }}
                              />
                              N/A
                            </label>
                          </div>
                          {homologacaoNaAnd ? (
                            <p className="text-xs text-muted">Fica como N/A.</p>
                          ) : (
                            <input
                              type="url"
                              inputMode="url"
                              value={linksAndamento.homologacao ?? ""}
                              onChange={(evento) => setLinksAndamento({ ...linksAndamento, homologacao: evento.target.value })}
                              className={inputCls}
                              placeholder="https://"
                              required
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
                if (mudou && statusAndamento === "encerrado") {
                  return (
                    <div className="flex flex-col gap-3">
                      <Campo label="Data de encerramento">
                        <input type="date" value={novoEncerramento} onChange={(e) => setNovoEncerramento(e.target.value)} className={inputCls} required />
                      </Campo>
                      {!atual?.possuiContrato && (
                        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3">
                          <p className="text-sm text-muted">Este processo não continua. Informe quem foi contratado e o valor da contratação ou aquisição.</p>
                          <Campo label="Contratado ou fornecedor">
                            <input value={contratadoAnd} onChange={(e) => setContratadoAnd(e.target.value)} className={inputCls} placeholder="Nome ou razão social" required />
                          </Campo>
                          <Campo label="CPF ou CNPJ">
                            <DocumentoComConsulta
                              value={documentoAnd}
                              nascimento={nascimentoAnd}
                              onChange={(documento) => {
                                setDocumentoAnd(documento);
                                if (documento.replace(/\D/g, "").length !== 11) setNascimentoAnd("");
                              }}
                              placeholder="000.000.000-00"
                              required
                            />
                          </Campo>
                          {documentoAnd.replace(/\D/g, "").length === 11 && (
                            <Campo label="Data de nascimento">
                              <input type="date" value={nascimentoAnd} onChange={(e) => setNascimentoAnd(e.target.value)} className={inputCls} required autoComplete="off" />
                            </Campo>
                          )}
                          {atual && permiteDoisContratados(atual.tipo) && (
                            <SegundoContratado
                              nome={contratado2And}
                              documento={documento2And}
                              nascimento={nascimento2And}
                              onChange={(nome, documento, nascimento) => {
                                setContratado2And(nome);
                                setDocumento2And(documento);
                                setNascimento2And(nascimento);
                              }}
                            />
                          )}
                          <Campo label="Valor da contratação ou aquisição">
                            <input value={valorAnd} onChange={(e) => setValorAnd(mascaraReais(e.target.value))} className={inputCls} inputMode="decimal" placeholder="0,00" required />
                          </Campo>
                        </div>
                      )}
                    </div>
                  );
                }
                if (pedePrevisao(statusAndamento) && statusAndamento !== "cancelado") {
                  return (
                    <Campo label="Data do prazo">
                      <input type="date" value={novoEncerramento} onChange={(e) => setNovoEncerramento(e.target.value)} className={inputCls} required />
                    </Campo>
                  );
                }
                return null;
              })()}
              <button type="submit" className="inline-flex h-11 items-center justify-center rounded-xl bg-pine text-sm font-medium text-sheet">
                Registrar
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={escolhaLink} onOpenChange={setEscolhaLink}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/50" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-30 max-h-[90vh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-sm md:-translate-x-1/2">
            <Dialog.Title className="font-display text-2xl text-ink">Qual link?</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted">Escolha o link. O campo volta na tela de andamento.</Dialog.Description>
            <div className="mt-4 flex flex-col gap-2">
              {TIPOS_LINK_ANDAMENTO.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const processo = lista.find((atual) => atual.id === andamentoId);
                    setLinksAndamento((previo) => ({
                      ...previo,
                      [item.id]: previo[item.id] ?? (processo ? processo[item.campo] : ""),
                    }));
                    setEscolhaLink(false);
                  }}
                  className="inline-flex h-11 items-center rounded-xl border border-line px-3 text-left text-sm font-medium text-ink"
                >
                  {item.rotulo}
                </button>
              ))}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-10 bg-ink/40" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-10 -translate-y-1/2 rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-sm md:-translate-x-1/2">
            <Dialog.Title className="font-display text-2xl text-ink">Excluir processo?</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted">O lançamento e o histórico saem da lista.</Dialog.Description>
            <div className="mt-4 flex gap-2">
              <Dialog.Close type="button" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-line text-sm font-medium">
                Cancelar
              </Dialog.Close>
              <button
                type="button"
                onClick={() => {
                  if (!deleteId) return;
                  const id = deleteId;
                  setDeleteId(null);
                  void persistir(
                    listaViva.current.filter((item) => item.id !== id),
                    null,
                    id,
                    "Processo excluído",
                  );
                }}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-seal text-sm font-medium text-sheet"
              >
                Excluir
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
    </SoltarProcessoContext.Provider>
  );
}

function CardAdmin({
  processo,
  processos,
  equipes,
  onMover,
  onEditar,
  onAndamento,
  onExcluir,
}: {
  processo: ProcessoAdmin;
  processos: ProcessoAdmin[];
  equipes: { id: string; nome: string; membros?: { nome: string }[] }[];
  onMover: (id: string, equipeId: string | null) => void;
  onEditar: () => void;
  onAndamento: () => void;
  onExcluir: () => void;
}) {
  const [detalhes, setDetalhes] = useState(false);
  const [finalidade, setFinalidade] = useState("");
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [moverAberto, setMoverAberto] = useState(false);
  const u = urgenciaAdmin(processo);
  const tom = TOM[u];
  const corStatus = indiceDoStatus(processo.status);
  const prazoUrgente = u === "vencido" || u === "hoje";
  return (
    <li
      draggable
      onDragStart={(evento) => {
        evento.dataTransfer.setData("text/plain", processo.id);
        evento.dataTransfer.effectAllowed = "move";
      }}
      className="relative flex h-full min-w-0 cursor-grab flex-col overflow-hidden rounded-2xl border border-line bg-sheet active:cursor-grabbing"
    >
      <span className={`absolute inset-y-0 left-0 w-1.5 resumo-barra-${corStatus}`} />
      <div className="flex flex-1 flex-col px-3 py-3 pl-4">
        <span className={`w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ${prazoUrgente ? tom.badge : `resumo-${corStatus} resumo-fundo-${corStatus}`}`}>{prazoAdminLabel(processo)}</span>
        <p className="mt-2 truncate font-display text-xl leading-none tracking-tight text-ink">
          {processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : statusAdminLabel(processo.status)}
        </p>
        <p className="mt-1 truncate text-sm leading-tight text-pine">
          {processo.tipo}
          {processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null
            ? ` · ${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}`
            : ""}
        </p>
        {processo.referencia && <p className="mt-1 truncate text-sm font-medium text-ink">{processo.referencia}</p>}
        <p className={`mt-1 truncate text-xs resumo-${corStatus}`}>{statusAdminLabel(processo.status)}</p>
        <div className="mt-auto flex flex-col gap-1.5 pt-3 sm:flex-row sm:flex-wrap">
          <button type="button" onClick={onAndamento} className="inline-flex h-8 w-full items-center rounded-lg bg-pine-soft px-2.5 text-xs font-medium text-pine sm:w-auto">
            Andamento
          </button>
          <button type="button" onClick={() => setDetalhes(true)} className="inline-flex h-8 w-full items-center rounded-lg border border-line px-2.5 text-xs font-medium text-ink sm:w-auto">
            Detalhes
          </button>
          <button type="button" onClick={() => setMoverAberto((v) => !v)} className="inline-flex h-8 w-full items-center rounded-lg border border-line px-2.5 text-xs font-medium text-ink sm:w-auto">
            Mover
          </button>
          <button type="button" onClick={onEditar} className="inline-flex h-8 w-full items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-medium text-ink sm:w-auto">
            <Pencil className="size-3.5" />
            Editar
          </button>
          <button type="button" onClick={onExcluir} className="inline-flex h-8 w-full items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-medium text-seal sm:w-auto">
            <Trash2 className="size-3.5" />
            Excluir
          </button>
        </div>
        {moverAberto && (
          <div className="mt-2 flex flex-col gap-1 rounded-xl border border-line bg-paper p-2">
            <p className="px-2 text-xs text-muted">Ou arraste o card até a equipe.</p>
            {processo.equipeId && (
              <button type="button" onClick={() => { setMoverAberto(false); onMover(processo.id, null); }} className="h-9 rounded-lg px-2 text-left text-sm font-medium text-ink hover:bg-sheet">
                Só meus
              </button>
            )}
            {equipes.filter((equipe) => equipe.id !== processo.equipeId).map((equipe) => (
              <button key={equipe.id} type="button" onClick={() => { setMoverAberto(false); onMover(processo.id, equipe.id); }} className="h-9 rounded-lg px-2 text-left text-sm font-medium text-ink hover:bg-sheet">
                {equipe.nome}
              </button>
            ))}
            {!processo.equipeId && equipes.length === 0 && (
              <p className="px-2 text-sm text-muted">Crie uma equipe para mover o processo.</p>
            )}
          </div>
        )}
      </div>
      <Dialog.Root open={detalhes} onOpenChange={(aberto) => { setDetalhes(aberto); if (!aberto) { setHistoricoAberto(false); setFinalidade(""); } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-20 bg-ink/40" />
          <Dialog.Content
            className="fixed inset-x-3 top-4 bottom-4 z-20 flex flex-col overflow-hidden rounded-2xl border border-line bg-sheet md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[90vh] md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2"
            onInteractOutside={(evento) => {
              if (historicoAberto) evento.preventDefault();
            }}
            onPointerDownOutside={(evento) => {
              if (historicoAberto) evento.preventDefault();
            }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <Dialog.Title className="font-display text-2xl text-ink">
                  {processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "Processo"}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-pine">
                  {processo.tipo}
                  {processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null
                    ? ` · ${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}`
                    : ""}
                </Dialog.Description>
              </div>
              <Dialog.Close className="grid size-10 place-items-center rounded-lg text-muted" aria-label="Fechar">
                <X className="size-4" />
              </Dialog.Close>
            </div>
            <div className="overflow-y-auto px-5 py-4">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <Info rotulo="Número do processo" valor={processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—"} />
                <Info rotulo="Número do tipo" valor={processo.tipoNumero != null ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno ?? ""}` : "—"} />
                <Info rotulo="Referência" valor={processo.referencia || "—"} />
                <Info rotulo="Status" valor={statusAdminLabel(processo.status)} />
                <Info
                  rotulo="Objeto"
                  valor={processo.objeto || "—"}
                  largo
                  justificar
                  copiar
                  extra={processo.objeto.trim() ? (
                    <button
                      type="button"
                      aria-label="Gerar finalidade do objeto"
                      title="Gerar finalidade"
                      onClick={() => {
                        const texto = finalidadeDoObjeto(processo.objeto);
                        setFinalidade(texto);
                        void navigator.clipboard.writeText(texto);
                      }}
                      className="grid size-6 place-items-center rounded-md text-muted"
                    >
                      <Target className="size-3.5" />
                    </button>
                  ) : null}
                />
                {finalidade ? <p className="col-span-2 whitespace-pre-wrap break-words text-xs font-medium text-ink">{finalidade}</p> : null}
                <Info rotulo="Comunicação interna" valor={processo.ciNumero != null ? formatarPeca(processo.ciNumero, processo.ciAno) : "—"} />
                <Info rotulo="Origem da CI" valor={processo.ciOrigem || "—"} />
                <Info rotulo="Parecer" valor={processo.parecerNa ? "N/A" : processo.parecerNumero != null ? formatarPeca(processo.parecerNumero, processo.parecerAno) : "—"} />
                <Info rotulo="Início" valor={tipoSimples(processo.tipo) ? "—" : formatDate(processo.dataInicio)} />
                <Info rotulo="Prazo" valor={processo.previsaoEtapa ? textoPrazo(processo.previsaoEtapa) : "—"} />
                <Info rotulo="Encerramento" valor={tipoSimples(processo.tipo) ? "—" : formatDate(processo.encerramento)} />
                <Info rotulo="Aviso" valor={`${processo.alertaDias} dias antes`} />
                <Info rotulo="Contratado ou fornecedor" valor={processo.contratado || "—"} />
                <Info rotulo="CPF ou CNPJ" valor={processo.documento || "—"} />
                {processo.contratado2 ? (
                  <>
                    <Info rotulo="Segundo contratado ou fornecedor" valor={processo.contratado2} />
                    <Info rotulo="CPF ou CNPJ" valor={processo.documento2 || "—"} />
                  </>
                ) : null}
                {(perfilContratacao(processo.status).fim || processo.vigenciaInicio) && (
                  <Info rotulo="Vigência" valor={processo.vigenciaInicio ? `${formatDate(processo.vigenciaInicio)} a ${processo.vigenciaFim ? formatDate(processo.vigenciaFim) : "—"}` : "—"} largo />
                )}
                {processo.pagamentoDemanda ? (
                  <>
                    <Info rotulo={perfilContratacao(processo.status).contratado && !perfilContratacao(processo.status).fim ? "Valor Homologado" : perfilContratacao(processo.status).contratado || processo.possuiContrato ? "Valor anual" : "Valor da contratação"} valor={formatarReais(processo.valorTotalCentavos)} />
                    {!(perfilContratacao(processo.status).contratado && !perfilContratacao(processo.status).fim) && (
                      <Info rotulo="Valor mensal" valor={formatarReais(processo.pagamentos.length > 0 ? somaPagamentos(processo.pagamentos) : processo.valorMensalCentavos)} />
                    )}
                  </>
                ) : perfilContratacao(processo.status).contratado && !perfilContratacao(processo.status).fim ? (
                  <Info rotulo="Valor Homologado" valor={formatarReais(processo.valorTotalCentavos)} />
                ) : perfilContratacao(processo.status).contratado || processo.possuiContrato ? (
                  <>
                    <Info rotulo="Valor anual" valor={formatarReais(processo.valorTotalCentavos)} />
                    <Info rotulo="Valor mensal" valor={formatarReais(processo.valorMensalCentavos)} />
                  </>
                ) : (
                  <>
                    <Info rotulo="Valor estimado" valor={formatarReais(processo.valorEstimadoCentavos)} />
                    {processo.valorTotalCentavos != null ? <Info rotulo="Valor da contratação" valor={formatarReais(processo.valorTotalCentavos)} /> : null}
                  </>
                )}
                <Info rotulo="Lançado por" valor={processo.autorNome || "sem nome"} />
                <Info rotulo="Equipe" valor={equipes.find((equipe) => equipe.id === processo.equipeId)?.nome ?? "Só meus"} />
              </dl>
              {processo.pagamentos.some((item) => !item.invalido) && (
                <ul className="mt-3 max-h-[4.5rem] overflow-y-auto text-sm leading-6">
                  {[...processo.pagamentos].filter((item) => !item.invalido).sort((a, b) => (!a.data || !b.data ? (a.data ? -1 : b.data ? 1 : 0) : b.data.localeCompare(a.data))).map((item) => (
                    <li key={item.id} className="truncate text-ink">
                      {item.data ? formatDate(item.data) : "Sem data"}
                      {item.fornecedorNome ? ` · ${item.fornecedorNome}` : ""}
                      {item.descricao ? ` · ${item.descricao}` : ""}
                      <span className="ml-2 font-medium">{formatarReais(item.valorCentavos)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-col gap-2">
                {processo.linkAberturaNa ? (
                  <p className="inline-flex h-11 items-center rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink">Publicação: N/A</p>
                ) : processo.linkAbertura ? (
                  <BotaoLink href={processo.linkAbertura} texto="Publicação">
                    <Megaphone className="size-4" />
                  </BotaoLink>
                ) : null}
                {processo.linkRetificacao && (
                  <BotaoLink href={processo.linkRetificacao} texto="Retificação">
                    <FilePen className="size-4" />
                  </BotaoLink>
                )}
                {processo.linkCancelamentoNa ? (
                  <p className="inline-flex h-11 items-center rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink">Cancelamento: N/A</p>
                ) : processo.linkCancelamento ? (
                  <BotaoLink href={processo.linkCancelamento} texto="Cancelamento">
                    <Ban className="size-4" />
                  </BotaoLink>
                ) : null}
                {processo.linkHomologacaoNa ? (
                  <p className="inline-flex h-11 items-center rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink">Homologação: N/A</p>
                ) : processo.linkHomologacao ? (
                  <BotaoLink href={processo.linkHomologacao} texto="Homologação">
                    <BadgeCheck className="size-4" />
                  </BotaoLink>
                ) : null}
                {processo.linkPncpNa ? (
                  <p className="inline-flex h-11 items-center rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink">PNCP: N/A</p>
                ) : processo.linkPncp ? (
                  <BotaoLink href={processo.linkPncp} texto="PNCP">
                    <BandeiraBrasil />
                  </BotaoLink>
                ) : null}
              </div>
              <h3 className="mt-5 font-display text-xl text-ink">Histórico</h3>
              {processo.historico.length === 0 ? (
                <p className="mt-2 text-sm text-muted">Nenhum lançamento.</p>
              ) : (
                <ol className="mt-2 flex flex-col gap-2">
                  {[...processo.historico].reverse().slice(0, 2).map((item) => (
                    <li key={item.id} className="text-sm">
                      <span className="text-xs text-muted">
                        {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(item.em))}
                        {" · "}
                        {item.autorNome || "sem nome"}
                      </span>
                      <span className="mt-0.5 block text-ink">{item.texto}</span>
                      {item.link && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-pine"
                        >
                          <Link2 className="size-3.5" />
                          Link
                        </a>
                      )}
                    </li>
                  ))}
                  {processo.historico.length > 2 && (
                    <li>
                      <button type="button" onClick={() => setHistoricoAberto(true)} className="text-sm font-medium text-pine">
                        Exibir mais
                      </button>
                    </li>
                  )}
                </ol>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root open={historicoAberto} onOpenChange={setHistoricoAberto}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/40" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-30 flex max-h-[85vh] -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-sheet md:left-1/2 md:w-full md:max-w-lg md:-translate-x-1/2">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <Dialog.Title className="font-display text-2xl text-ink">Histórico</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted">
                  {processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : processo.tipo}
                </Dialog.Description>
              </div>
              <Dialog.Close className="grid size-10 place-items-center rounded-lg text-muted" aria-label="Fechar">
                <X className="size-4" />
              </Dialog.Close>
            </div>
            <ol className="flex flex-col gap-3 overflow-y-auto px-5 py-4">
              {[...processo.historico].reverse().map((item) => (
                <li key={item.id} className="text-sm">
                  <span className="text-xs text-muted">
                    {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(item.em))}
                    {" · "}
                    {item.autorNome || "sem nome"}
                  </span>
                  <span className="mt-0.5 block text-justify text-ink">{item.texto}</span>
                  {item.link && (
                    <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-pine">
                      <Link2 className="size-3.5" />
                      Link
                    </a>
                  )}
                </li>
              ))}
            </ol>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </li>
  );
}

function LinhaDoc({ children, tipo = "recuo" }: { children: ReactNode; tipo?: "titulo" | "nota" | "recuo" | "cita" | "centro" | "direita" | "ident" | "secao" }) {
  const classe =
    tipo === "titulo" ? "text-center font-bold"
    : tipo === "nota" ? "mb-3 text-center text-[9pt] italic"
    : tipo === "recuo" ? "mb-3 text-justify indent-[1.25cm]"
    : tipo === "cita" ? "mb-3 ml-[1.25cm] text-justify"
    : tipo === "centro" ? "text-center"
    : tipo === "direita" ? "mb-3 text-right"
    : tipo === "secao" ? "mb-3 font-bold"
    : "";
  return <p className={classe}>{children}</p>;
}

function dataDocumento(cidade: string) {
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return cidade.trim() ? `${cidade.trim()}, ${data}.` : `${data}.`;
}

function PreviaTermo({ processo, assinante, funcao, cidade }: { processo: ProcessoAdmin; assinante: string; funcao: string; cidade: string }) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipo = processo.tipo.toLocaleUpperCase("pt-BR");
  const tipoFrase = processo.tipo.toLocaleLowerCase("pt-BR");
  const peca = processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}` : "";
  const contratado = processo.contratado.trim().toLocaleUpperCase("pt-BR") || "____________________";
  const digitos = processo.documento.replace(/\D/g, "");
  const docRotulo = digitos.length === 11 ? "CPF" : "CNPJ";
  const doc = mascaraDocumento(processo.documento) || processo.documento.trim() || "____________________";
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade.trim() ? `Presidente da Câmara Municipal de ${cidade.trim()}` : funcao || "Função";
  return (
    <>
      <LinhaDoc tipo="titulo">TERMO DE ENCERRAMENTO DE PROCESSO DE {tipo}</LinhaDoc>
      <LinhaDoc tipo="ident"><b>PROCESSO ADMINISTRATIVO Nº {numero}</b></LinhaDoc>
      <LinhaDoc tipo="ident"><b>{peca ? `${tipo} ${peca}` : tipo}</b></LinhaDoc>
      <LinhaDoc><b>Considerando</b> o disposto na Lei nº 14.133/2021, que estabelece normas gerais de licitação e contratação para a Administração Pública;</LinhaDoc>
      <LinhaDoc><b>Considerando</b> que o presente processo de {tipoFrase}, identificado pelo nº {numero}, foi conduzido conforme os requisitos legais e normativos aplicáveis, garantindo a regularidade da despesa pública;</LinhaDoc>
      <LinhaDoc><b>Considerando</b> que o pagamento referente à despesa foi devidamente realizado em favor de <b>{contratado}</b>, inscrito no {docRotulo} <b>{doc}</b>, conforme comprovante de pagamento anexo anteriormente;</LinhaDoc>
      <LinhaDoc><b>Considerando</b> que não há pendências documentais, financeiras ou administrativas relacionadas ao presente processo;</LinhaDoc>
      <LinhaDoc><b>Resolve-se</b> pelo <b>encerramento do processo de</b> {tipoFrase}, com o devido arquivamento dos documentos pertinentes, garantindo a transparência e conformidade com os princípios da administração pública.</LinhaDoc>
      <LinhaDoc>Registra-se para os devidos fins.</LinhaDoc>
      <LinhaDoc>{dataDocumento(cidade)}</LinhaDoc>
      <LinhaDoc tipo="centro"><b>{assinante || "Quem assina"}</b></LinhaDoc>
      <LinhaDoc tipo="centro">{funcaoFinal}</LinhaDoc>
    </>
  );
}

function PreviaParecer({ processo, fundamento, assinante, funcao, cidade }: { processo: ProcessoAdmin; fundamento: string; assinante: string; funcao: string; cidade: string }) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipo = processo.tipo.toLocaleUpperCase("pt-BR");
  const peca = processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}` : "";
  const objeto = processo.objeto.trim().replace(/[.;]\s*$/, "") || "da contratação descrita nos autos";
  const fornecedor = processo.contratado.trim() ? `pelo(s) fornecedor(es) ${processo.contratado.trim().toLocaleUpperCase("pt-BR")}` : "pelo(s) fornecedor(es)";
  const base = fundamento.trim();
  const baseTitulo = base ? base.charAt(0).toLocaleUpperCase("pt-BR") + base.slice(1) : "";
  const direta = processo.tipo === "Dispensa de Licitação" || processo.tipo === "Inexigibilidade de Licitação";
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade.trim() ? `Presidente da Câmara Municipal de ${cidade.trim()}` : funcao || "Função";
  return (
    <>
      <LinhaDoc tipo="titulo">SOLICITAÇÃO DE PARECERES TÉCNICOS</LinhaDoc>
      <LinhaDoc tipo="titulo">PROCEDIMENTO DE {tipo}</LinhaDoc>
      {baseTitulo ? <LinhaDoc tipo="nota">({baseTitulo})</LinhaDoc> : null}
      <LinhaDoc tipo="ident"><b>Procedimento Administrativo nº: {numero}</b></LinhaDoc>
      <LinhaDoc tipo="ident"><b>{peca ? `${processo.tipo}: ${peca}` : processo.tipo}</b></LinhaDoc>
      <LinhaDoc>Considerando a necessidade de {objeto}, conforme especificado no Termo de Referência – TR constante dos autos;</LinhaDoc>
      <LinhaDoc>Considerando a proposta apresentada {fornecedor}, bem como os documentos exigidos para comprovação da sua habilitação;</LinhaDoc>
      <LinhaDoc>Considerando a justificativa e os fundamentos fático-legais apresentados pelo Agente de Contratação;</LinhaDoc>
      {direta ? (
        <>
          <LinhaDoc>Considerando o que dispõe o art. 72 da Lei nº 14.133, de 2021, notadamente ao que expressa seu inciso III:</LinhaDoc>
          <LinhaDoc tipo="cita">Art. 72. O processo de contratação direta, que compreende os casos de inexigibilidade e de dispensa de licitação, deverá ser instruído com os seguintes documentos:</LinhaDoc>
          <LinhaDoc tipo="cita">[...]</LinhaDoc>
          <LinhaDoc tipo="cita">III - parecer jurídico e pareceres técnicos, se for o caso, que demonstrem o atendimento dos requisitos exigidos;</LinhaDoc>
          <LinhaDoc tipo="cita">[...]</LinhaDoc>
        </>
      ) : (
        <LinhaDoc>Considerando o que dispõe a Lei nº 14.133, de 2021, notadamente quanto à necessidade de parecer jurídico e de pareceres técnicos que demonstrem o atendimento dos requisitos exigidos;</LinhaDoc>
      )}
      <LinhaDoc>Considerando assim, e por fim, que a referida contratação deve em tudo atender a lei e a essência de todos os princípios aplicáveis que norteiam as atividades da Administração Pública,</LinhaDoc>
      <LinhaDoc><b>SOLICITA, </b>a Vossas Senhorias, que emita Parecer Jurídico e Parecer Técnico exercitando o controle de legalidade, cuja conclusão nesse sentido deve ser expressa, caso o processo assim demande. Expressa também deve ser orientação quanto à possibilidade de adjudicação, homologação e autorização para contratação.</LinhaDoc>
      <LinhaDoc>Sem mais para o momento, subscrevo.</LinhaDoc>
      <LinhaDoc tipo="direita">{dataDocumento(cidade)}</LinhaDoc>
      <LinhaDoc tipo="centro"><b>{assinante || "Quem assina"}</b></LinhaDoc>
      <LinhaDoc tipo="centro">{funcaoFinal}</LinhaDoc>
    </>
  );
}

function PreviaJustificativa({ processo, fundamento, assinante, funcao, cidade, desclassificados, houve }: { processo: ProcessoAdmin; fundamento: string; assinante: string; funcao: string; cidade: string; desclassificados: Record<number, string>; houve: boolean }) {
  const todos = processo.cotacoes.flatMap((cotacao) => cotacao.fornecedores);
  const fornecedores = todos.filter((item) => item.fornecedor.trim() && item.valorCentavos > 0);
  if (!fornecedores.length) return <LinhaDoc>Este processo ainda não tem cotação.</LinhaDoc>;
  const motivos = new Map(houve ? Object.entries(desclassificados).map(([indice, motivo]) => [Number(indice), motivo.trim()]) : []);
  const ordem = todos.map((item, indice) => ({ ...item, indice })).filter((item) => item.fornecedor.trim() && item.valorCentavos > 0).sort((a, b) => a.valorCentavos - b.valorCentavos || a.indice - b.indice);
  const escolhido = ordem.find((item) => !motivos.has(item.indice));
  if (!escolhido) return <LinhaDoc>É preciso permanecer ao menos um fornecedor apto.</LinhaDoc>;
  const media = Math.round(fornecedores.reduce((total, item) => total + item.valorCentavos, 0) / fornecedores.length);
  const posicao = (item: (typeof ordem)[number]) => ordem.findIndex((atual) => atual.indice === item.indice);
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const peca = processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}` : "";
  const objeto = pontoFinal(processo.objeto.trim() || "da contratação descrita nos autos");
  const direta = processo.tipo === "Dispensa de Licitação" || processo.tipo === "Inexigibilidade de Licitação";
  const limite75 = /inciso II do artigo 75/i.test(fundamento);
  const aposNumero = processo.tipo === "Dispensa de Licitação" ? "(art. 72 e 75 da Lei 14.133/2021)" : processo.tipo === "Inexigibilidade de Licitação" ? "(art. 72 e 74 da Lei 14.133/2021)" : "";
  const linhaTipo = [peca ? `${processo.tipo}: ${peca}` : processo.tipo, aposNumero].filter(Boolean).join(" ");
  const artigo = fundamento.trim() ? artigoDaJustificativa(fundamento) : "fundamento legal";
  const anteriores = ordem.filter((item) => motivos.has(item.indice) && posicao(item) < posicao(escolhido));
  const posteriores = ordem.filter((item) => motivos.has(item.indice) && posicao(item) > posicao(escolhido));
  const comparacao = (centavos: number) => centavos < media ? <><b>abaixo do preço médio</b> de mercado</> : <><b>compatível com o preço médio</b> de mercado</>;
  const fecho = anteriores.length === 0 ? "conforme demonstrado pelo balizador de preço." : anteriores.length === 1 ? "após a inabilitação da primeira colocada, conforme demonstrado pelo balizador de preço." : "após a inabilitação das primeiras colocadas, conforme demonstrado pelo balizador de preço.";
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade.trim() ? `Presidente da Câmara Municipal de ${cidade.trim()}` : funcao || "Função";
  return (
    <>
      <LinhaDoc tipo="titulo">JUSTIFICATIVA DO PREÇO E ESCOLHA DO FORNECEDOR</LinhaDoc>
      <LinhaDoc tipo="nota">(Lei 14.133 de 01 de abril de 2021)</LinhaDoc>
      <LinhaDoc tipo="ident"><b>Ref.: </b>{objeto}</LinhaDoc>
      <LinhaDoc tipo="ident"><b>Processo Administrativo: {numero}</b></LinhaDoc>
      <LinhaDoc tipo="ident"><b>{linhaTipo}</b></LinhaDoc>
      <LinhaDoc tipo="secao">1. JUSTIFICATIVA DO PREÇO PROPOSTO E BALIZADOR DE MERCADO</LinhaDoc>
      <LinhaDoc>O preço global estimado de <b>{reaisDocumento(escolhido.valorCentavos)}</b> ({reaisPorExtenso(escolhido.valorCentavos)}) para a aquisição é justificado e demonstrado como vantajoso para a Administração, em cumprimento ao <b>{direta ? "Art. 72, inciso VII, da Lei 14.133/2021" : "Lei nº 14.133/2021"}</b>.</LinhaDoc>
      <LinhaDoc>Para balizar o preço, foi realizada uma pesquisa de mercado que incluiu a coleta de {numeroPorExtenso(fornecedores.length)} {fornecedores.length === 1 ? "orçamento formal" : "orçamentos formais"} com empresas do ramo (anexados a este processo), resultando na seguinte referência de preço:</LinhaDoc>
      <table className="mb-3 w-full border-collapse text-center">
        <thead><tr>{fornecedores.map((item) => <th key={item.documento + item.fornecedor} className="border border-black bg-[#f3f3f3] px-1 py-1">{nomeTabelaCotacao(item.fornecedor, fornecedores.length)}</th>)}</tr></thead>
        <tbody><tr>{fornecedores.map((item) => <td key={item.documento + item.valorCentavos} className="border border-black px-1 py-1">{reaisDocumento(item.valorCentavos)}</td>)}</tr></tbody>
      </table>
      <LinhaDoc tipo="secao">• Preço Médio de Mercado Apurado: {reaisDocumento(media)}</LinhaDoc>
      <LinhaDoc>
        {anteriores.length === 0 ? (
          <>Dessa forma, a proposta apresentada pela empresa <b>{escolhido.fornecedor}</b>, no valor de <b>{reaisDocumento(escolhido.valorCentavos)}</b>, encontra-se {comparacao(escolhido.valorCentavos)} e demonstra compatibilidade de custos, sendo o valor global uma estimativa de gastos para atendimento das demandas durante o exercício.</>
        ) : (
          <>
            {anteriores.map((item, indice) => {
              const lugar = posicao(item) + 1;
              const motivo = motivos.get(item.indice) ?? "";
              return (
                <span key={item.indice}>
                  {indice > 0 ? ", " : null}
                  {lugar === 1 ? <>Considerando que a proposta apresentada pela empresa <b>{item.fornecedor}</b>, no valor de <b>{reaisDocumento(item.valorCentavos)}</b>, encontra-se {comparacao(item.valorCentavos)} e demonstra compatibilidade de custos, porém, apesar de apresentar menor valor, {motivo}, sendo assim, inapta para o prosseguimento do processo</> : <>passamos para a {colocada(lugar)} colocada <b>{item.fornecedor}</b>, no valor de <b>{reaisDocumento(item.valorCentavos)}</b>, porém, {motivo}, sendo assim, inapta para o prosseguimento do processo</>}
                </span>
              );
            })}
            {", "}passamos para a {colocada(posicao(escolhido) + 1)} colocada <b>{escolhido.fornecedor}</b>, no valor de <b>{reaisDocumento(escolhido.valorCentavos)}</b> que ainda se encontra {comparacao(escolhido.valorCentavos)} e demonstra compatibilidade de custos, sendo o valor global uma estimativa de gastos para atendimento das demandas durante o exercício.
          </>
        )}
        {posteriores.length > 0 ? ` Registra-se, ainda, a desclassificação de ${posteriores.map((item) => `${item.fornecedor}, ${motivos.get(item.indice)}`).join("; ")}.` : ""}
      </LinhaDoc>
      <LinhaDoc>Cabe ressaltar que também foi realizada consulta no site oficial do governo federal Portal Nacional de Compras Públicas <b>PNCP (ANEXO AO ETP)</b>, a fim de comprovação de compatibilidade de preço com demais órgãos públicos.</LinhaDoc>
      <LinhaDoc tipo="secao">2. FUNDAMENTAÇÃO LEGAL</LinhaDoc>
      <LinhaDoc>A presente Justificativa de Preço instrui o processo de <b>{processo.tipo}</b>, fundamentado no <b>{artigo}</b>{limite75 ? <>, que se aplica a contratações de serviços e compras de valor inferior a <b>R$ 65.492,11</b>.</> : "."}</LinhaDoc>
      <LinhaDoc tipo="secao">3. CONCLUSÃO</LinhaDoc>
      <LinhaDoc>Fica comprovado que o preço global proposto de <b>{reaisDocumento(escolhido.valorCentavos)}</b> está de acordo com os preços praticados no mercado e é <b>o mais vantajoso</b> para a Administração, {fecho}</LinhaDoc>
      <LinhaDoc tipo="direita">{dataDocumento(cidade)}</LinhaDoc>
      <LinhaDoc tipo="centro"><b>{assinante || "Quem assina"}</b></LinhaDoc>
      <LinhaDoc tipo="centro">{funcaoFinal}</LinhaDoc>
    </>
  );
}

function EncaixePrevia({ children }: { children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const miolo = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const caixaEl = caixa.current;
    const mioloEl = miolo.current;
    if (!caixaEl || !mioloEl) return;
    const medir = () => {
      const largura = 680;
      const altura = mioloEl.scrollHeight || 1;
      const sx = caixaEl.clientWidth / largura;
      const sy = caixaEl.clientHeight / altura;
      const proxima = Math.min(1, sx, sy);
      setEscala((atual) => (Math.abs(atual - proxima) < 0.01 ? atual : proxima));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(caixaEl);
    return () => obs.disconnect();
  }, [children]);
  return (
    <div ref={caixa} className="h-full overflow-hidden">
      <div ref={miolo} className="origin-top" style={{ width: 680, transform: `scale(${escala})` }}>
        {children}
      </div>
    </div>
  );
}

function PainelDocumentos({
  processos,
  equipes,
  onTela,
}: {
  processos: ProcessoAdmin[];
  equipes: { id: string; nome: string; membros?: { nome: string }[] }[];
  onTela?: (aberta: boolean) => void;
}) {
  const [processoId, setProcessoId] = useState("");
  const [tipoDoc, setTipoDoc] = useState<"capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao" | null>(null);
  const [previsaoAberta, setPrevisaoAberta] = useState(false);
  const [contador, setContador] = useState<ContadorPrevisao | null>(null);
  const [contadorTipo, setContadorTipo] = useState<"proprio" | "terceirizado">("proprio");
  const [contadorNome, setContadorNome] = useState("");
  const [contadorFuncao, setContadorFuncao] = useState("");
  const [contadorRegistro, setContadorRegistro] = useState("");
  const [contadorAte, setContadorAte] = useState("");
  const [contadorProcesso, setContadorProcesso] = useState("");
  const [contadorDocumento, setContadorDocumento] = useState("");
  const [contadorRt, setContadorRt] = useState("");
  const [contadorEditando, setContadorEditando] = useState(true);
  const [contadorErro, setContadorErro] = useState("");
  const [contadorSalvando, setContadorSalvando] = useState(false);
  const [editorAberto, setEditorAberto] = useState(false);
  const onTelaRef = useRef(onTela);
  onTelaRef.current = onTela;
  useEffect(() => {
    onTelaRef.current?.(editorAberto);
    const raiz = document.documentElement;
    const corpo = document.body;
    const anterior = raiz.style.overflow;
    const anteriorCorpo = corpo.style.overflow;
    if (editorAberto) {
      raiz.style.overflow = "hidden";
      corpo.style.overflow = "hidden";
    }
    return () => {
      onTelaRef.current?.(false);
      raiz.style.overflow = anterior;
      corpo.style.overflow = anteriorCorpo;
    };
  }, [editorAberto]);
  const [previsaoCidade, setPrevisaoCidade] = useState("");
  const [previaCheia, setPreviaCheia] = useState(false);
  const [dotacoes, setDotacoes] = useState<{ ficha: string }[]>([{ ficha: "" }]);
  const [catalogoDotacoes, setCatalogoDotacoes] = useState<Dotacao[]>(() => DOTACOES.filter((item) => item.ficha <= 30));
  const [listaDotacoesAberta, setListaDotacoesAberta] = useState(false);
  const [fichaEditando, setFichaEditando] = useState<number | null>(null);
  const [rascunhoDotacao, setRascunhoDotacao] = useState<Dotacao | null>(null);
  const [erroDotacao, setErroDotacao] = useState("");
  const [previsaoDocErro, setPrevisaoDocErro] = useState("");
  const [itensExtrato, setItensExtrato] = useState<{ id: string; fundamento: string; assinatura: string; contrato: boolean }[]>([]);
  const [extratoEscolha, setExtratoEscolha] = useState("");
  const [idsCapa, setIdsCapa] = useState<{ id: string; volume: boolean; numero: string }[]>([]);
  const [capaEscolha, setCapaEscolha] = useState("");
  const [volumeCapa, setVolumeCapa] = useState(false);
  const [numeroVolume, setNumeroVolume] = useState("");
  const [erroVolume, setErroVolume] = useState("");
  const [termoAssinante, setTermoAssinante] = useState("");
  const [termoFuncao, setTermoFuncao] = useState("");
  const [termoTimbre, setTermoTimbre] = useState<TimbradoEquipe | null>(null);
  const [termoAviso, setTermoAviso] = useState("");
  const [parecerFundamento, setParecerFundamento] = useState("");
  const [houveDesclassificacao, setHouveDesclassificacao] = useState(false);
  const [desclassificados, setDesclassificados] = useState<Record<number, string>>({});
  const [precoErro, setPrecoErro] = useState("");
  const processo = processos.find((item) => item.id === processoId) ?? null;
  const ordenados = [...processos].sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));

  function mostrarTimbre(timbre: TimbradoEquipe | null) {
    if (!timbre) {
      setPrevisaoCidade("");
      return;
    }
    setPrevisaoCidade(timbre.linha2.trim() || "");
  }

  function prepararTimbre(alvo: ProcessoAdmin, abrir: () => void) {
    setTermoAssinante("");
    setTermoFuncao("");
    setTermoTimbre(null);
    abrir();
    if (!alvo.equipeId) {
      setTermoAviso("Mova o processo para uma equipe. O timbrado é o da equipe.");
      return;
    }
    setTermoAviso("");
    void lerTimbradoEquipe({ data: alvo.equipeId })
      .then((timbre) => {
        setTermoTimbre(timbre);
        mostrarTimbre(timbre);
        if (!timbre) setTermoAviso("Esta equipe ainda não tem timbrado na área restrita.");
      })
      .catch((err: unknown) => setTermoAviso(err instanceof Error ? err.message : "Não foi possível carregar o timbrado."));
  }

  function abrirTipo(tipo: "capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao") {
    if (tipo === "previsao") {
      setContadorErro("");
      setContadorSalvando(true);
      void lerContadorPrevisao()
        .then((atual) => {
          const processo = atual?.processoId ? ordenados.find((item) => item.id === atual.processoId) : undefined;
          const nome = processo?.contratado.trim() || atual?.nome || "";
          const documento = processo?.documento.trim() || atual?.documento || "";
          const ate = processo?.vigenciaFim || atual?.validoAte || "";
          setContador(atual ? { ...atual, nome, documento, validoAte: ate } : null);
          setContadorTipo(atual?.tipo ?? "proprio");
          setContadorNome(nome);
          setContadorFuncao(atual?.funcao ?? "");
          setContadorRegistro(atual?.registro ?? "");
          setContadorAte(ate);
          setContadorProcesso(atual?.processoId ?? "");
          setContadorDocumento(documento);
          setContadorRt(atual?.nomeRt ?? "");
          const vigente = Boolean(atual && ate >= todayIso() && (atual.tipo === "proprio" || atual.nomeRt.trim()));
          setContadorEditando(!vigente);
          setPrevisaoAberta(!vigente);
          if (vigente) {
            const id = ordenados.some((item) => item.id === processoId) ? processoId : ordenados[0]?.id ?? "";
            setEditorAberto(true);
            setTipoDoc("previsao");
            setPreviaCheia(false);
            setPrevisaoDocErro("");
            setDotacoes([{ ficha: "" }]);
            setProcessoId(id);
            void listarDotacoes().then((lista) => { if (lista.length) setCatalogoDotacoes(lista.filter((item) => item.ficha <= 30)); }).catch(() => undefined);
            const alvo = ordenados.find((item) => item.id === id);
            if (alvo?.equipeId) {
              void lerTimbradoEquipe({ data: alvo.equipeId })
                .then((timbre) => mostrarTimbre(timbre))
                .catch(() => mostrarTimbre(null));
            } else setPrevisaoCidade("");
          }
        })
        .catch((err: unknown) => {
          setContadorErro(err instanceof Error ? err.message : "Não foi possível carregar o cadastro.");
          setPrevisaoAberta(true);
        })
        .finally(() => setContadorSalvando(false));
      return;
    }
    if (ordenados.length === 0) return;
    const id = ordenados.some((item) => item.id === processoId) ? processoId : ordenados[0].id;
    const escolhido = ordenados.find((item) => item.id === id);
    if (!escolhido) return;
    setTipoDoc(tipo);
    setProcessoId(id);
    setEditorAberto(true);
    setPreviaCheia(false);
    setTermoAviso("");
    setPrecoErro("");
    setErroVolume("");
    prepararDocumento(tipo, escolhido);
  }

  function prepararDocumento(tipo: "capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao", escolhido: ProcessoAdmin) {
    if (tipo === "capa") {
      setIdsCapa([]);
      setCapaEscolha("");
      setVolumeCapa(false);
      setNumeroVolume("");
      setErroVolume("");
      return;
    }
    if (tipo === "extrato") {
      setItensExtrato([{ id: escolhido.id, fundamento: fundamentoInicial(escolhido.tipo), assinatura: escolhido.vigenciaInicio ?? "", contrato: extratoPadraoContrato(escolhido) }]);
      setExtratoEscolha("");
      return;
    }
    if (tipo === "preco") {
      setParecerFundamento(fundamentoInicial(escolhido.tipo));
      setHouveDesclassificacao(false);
      setDesclassificados({});
      setPrecoErro("");
      const temCotacao = (escolhido.cotacoes ?? []).some((cotacao) => cotacao.fornecedores.length > 0);
      if (!temCotacao) {
        setTermoAssinante("");
        setTermoFuncao("");
        setTermoTimbre(null);
        setTermoAviso("Este processo ainda não tem cotação. Lance em Cotações.");
        return;
      }
    }
    if (tipo === "parecer" || tipo === "preco") setParecerFundamento(fundamentoInicial(escolhido.tipo));
    if (tipo === "termo" || tipo === "parecer" || tipo === "preco") prepararTimbre(escolhido, () => undefined);
  }

  const [ordemDocs, setOrdemDocs] = useState<("capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao")[]>(() => {
    const padrao = ["capa", "extrato", "termo", "parecer", "preco", "previsao"] as const;
    try {
      const lido = JSON.parse(localStorage.getItem("prazos.documentos.ordem") || "");
      if (!Array.isArray(lido)) return [...padrao];
      const validos = lido.filter((item): item is (typeof padrao)[number] => (padrao as readonly string[]).includes(item));
      return [...validos, ...padrao.filter((item) => !validos.includes(item))];
    } catch {
      return [...padrao];
    }
  });
  const docArrastado = useRef<string | null>(null);
  const ignorarCliqueDoc = useRef(false);
  const catalogoDocs: { tipo: "capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao"; rotulo: string; icone: ReactNode }[] = [
    { tipo: "capa", rotulo: "Imprimir Capa", icone: <Printer className="size-7" /> },
    { tipo: "extrato", rotulo: "Extrato", icone: <FileText className="size-7" /> },
    { tipo: "termo", rotulo: "Termo de Encerramento", icone: <FilePen className="size-7" /> },
    { tipo: "parecer", rotulo: "Solicitação de Parecer", icone: <Scale className="size-7" /> },
    { tipo: "preco", rotulo: "Justificativa de Preço", icone: <CircleDollarSign className="size-7" /> },
    { tipo: "previsao", rotulo: "Previsão de Recurso Orçamentários", icone: <Wallet className="size-7" /> },
  ];
  const botoes = ordemDocs.flatMap((tipo) => catalogoDocs.filter((item) => item.tipo === tipo));

  function soltarDocumento(destino: "capa" | "extrato" | "termo" | "parecer" | "preco" | "previsao") {
    const origem = docArrastado.current;
    docArrastado.current = null;
    if (!origem || origem === destino) return;
    setOrdemDocs((atual) => {
      const proxima = [...atual];
      const de = proxima.indexOf(origem as (typeof atual)[number]);
      const para = proxima.indexOf(destino);
      if (de < 0 || para < 0) return atual;
      const [item] = proxima.splice(de, 1);
      proxima.splice(para, 0, item);
      localStorage.setItem("prazos.documentos.ordem", JSON.stringify(proxima));
      return proxima;
    });
  }

  function acharDotacao(valor: string) {
    const numero = Number(valor.replace(/\D/g, ""));
    if (!Number.isInteger(numero) || numero < 1 || numero > 30) return null;
    return catalogoDotacoes.find((item) => item.ficha === numero) ?? null;
  }

  function gerarPrevisao() {
    const escolhido = ordenados.find((item) => item.id === processoId);
    const linhas = dotacoes.flatMap((item) => {
      const achada = acharDotacao(item.ficha);
      return achada ? [{ dotacao: `${dotacaoDocumento(achada.conta)}\n${achada.descricao}`, ficha: fichaDocumento(achada.ficha), fonte: `${achada.fonte}\n${achada.fonteNome}` }] : [];
    });
    if (!escolhido || !contador) {
      setPrevisaoDocErro("Escolha o processo.");
      return;
    }
    if (linhas.length !== dotacoes.filter((item) => item.ficha.trim()).length || !linhas.length) {
      setPrevisaoDocErro("Informe o número de uma ficha válida.");
      return;
    }
    if (!escolhido.equipeId) {
      setPrevisaoDocErro("Mova o processo para uma equipe. O timbrado é o da equipe.");
      return;
    }
    setPrevisaoDocErro("");
    void lerTimbradoEquipe({ data: escolhido.equipeId })
      .then((timbre) => {
        if (!timbre) throw new Error("Esta equipe ainda não tem timbrado na área restrita.");
        mostrarTimbre(timbre);
        return baixarPrevisao(escolhido, timbre, contador, linhas);
      })
      .catch((err: unknown) => setPrevisaoDocErro(err instanceof Error ? err.message : "Não foi possível gerar a previsão."));
  }

  const processoPrevia = ordenados.find((item) => item.id === processoId) ?? null;
  const linhasPrevia = dotacoes.flatMap((item) => {
    const achada = acharDotacao(item.ficha);
    return achada ? [achada] : [];
  });
  const dataPrevia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const assinantePrevia = contador ? (contador.tipo === "terceirizado" ? contador.nomeRt : contador.nome) : "";
  const previa = (
    <article className="bg-white px-8 py-8 font-[Arial,sans-serif] text-[11pt] leading-[1.15] text-[#111]">
      <p className="text-center font-bold">PREVISÃO DE RECURSO ORÇAMENTÁRIOS</p>
      <p className="mt-6 text-justify"><b>Ref.: </b>{processoPrevia?.objeto.trim() || "da contratação descrita nos autos."}</p>
      <p className="mt-6 text-justify indent-[1.25cm]">Declaro que existe provisão de recursos orçamentários à conta da dotação orçamentária:</p>
      <table className="mt-4 w-full border-collapse text-center">
        <thead>
          <tr className="bg-[#f3f3f3]">
            <th className="border border-black px-2 py-1 font-bold">DOTAÇÃO</th>
            <th className="border border-black px-2 py-1 font-bold">FICHA</th>
            <th className="border border-black px-2 py-1 font-bold">FONTE/ORIGEM</th>
          </tr>
        </thead>
        <tbody>
          {linhasPrevia.length ? linhasPrevia.map((item, indice) => (
            <tr key={`${item.ficha}-${indice}`}>
              <td className="border border-black px-2 py-1">{dotacaoDocumento(item.conta)}<br />{item.descricao}</td>
              <td className="border border-black px-2 py-1">{fichaDocumento(item.ficha)}</td>
              <td className="border border-black px-2 py-1">{item.fonte}<br />{item.fonteNome}</td>
            </tr>
          )) : (
            <tr>
              <td className="border border-black px-2 py-3 text-neutral-400" colSpan={3}>Informe a ficha</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="mt-8 text-right">{previsaoCidade ? `${previsaoCidade}, ${dataPrevia}.` : `${dataPrevia}.`}</p>
      <p className="mt-10 text-center font-bold">{assinantePrevia || "Responsável técnico"}</p>
      <p className="text-center">{contador?.funcao || "Função"}</p>
      <p className="text-center">{contador?.registro || "Registro"}</p>
    </article>
  );
  const previaAtual = tipoDoc === "previsao" || !tipoDoc ? previa : (
    <article className="bg-white px-8 py-8 font-[Arial,sans-serif] text-[11pt] leading-[1.15] text-[#111]">
      {tipoDoc === "capa" && processo ? (
        <div className="space-y-8">
          {[{ id: processo.id, volume: volumeCapa, numero: numeroVolume }, ...idsCapa].map((capa) => {
            const item = capa.id === processo.id ? processo : processos.find((atual) => atual.id === capa.id);
            if (!item) return null;
            const numero = item.numero ? rotuloNumero(item.numero, item.numeroAno) : "—";
            const tipoNumero = item.tipo !== "Outros" && item.tipoNumero != null ? `${String(item.tipoNumero).padStart(2, "0")}/${item.tipoAno ?? ""}` : "";
            return (
              <div key={capa.id}>
                <hr className="border-black" />
                {capa.volume && Number(capa.numero) >= 1 ? <p className="mt-3 text-center font-bold">VOLUME {romano(Number(capa.numero))}</p> : null}
                <p className="mt-3 text-center font-bold">Processo Administrativo: {numero}</p>
                <p className="text-center font-bold">{tipoNumero ? `${item.tipo}: ${tipoNumero}` : item.tipo}</p>
                <p className="mt-4 font-bold">OBJETO:</p>
                <p className="text-justify">{item.objeto.trim()}</p>
                <hr className="mt-3 border-black" />
              </div>
            );
          })}
        </div>
      ) : null}
      {tipoDoc === "extrato" ? (
        <div className="space-y-4 font-['Times_New_Roman',Times,serif] text-[12pt]">
          {itensExtrato.map((item) => {
            const atual = processos.find((candidato) => candidato.id === item.id);
            if (!atual) return null;
            return <p key={item.id} className="text-justify" dangerouslySetInnerHTML={{ __html: textoExtrato(atual, item.fundamento, item.assinatura, item.contrato) }} />;
          })}
        </div>
      ) : null}
      {tipoDoc === "termo" && processo ? <PreviaTermo processo={processo} assinante={termoAssinante} funcao={termoFuncao} cidade={previsaoCidade || termoTimbre?.linha2.trim() || ""} /> : null}
      {tipoDoc === "parecer" && processo ? <PreviaParecer processo={processo} fundamento={parecerFundamento} assinante={termoAssinante} funcao={termoFuncao} cidade={previsaoCidade || termoTimbre?.linha2.trim() || ""} /> : null}
      {tipoDoc === "preco" && processo ? <PreviaJustificativa processo={processo} fundamento={parecerFundamento} assinante={termoAssinante} funcao={termoFuncao} cidade={previsaoCidade || termoTimbre?.linha2.trim() || ""} desclassificados={desclassificados} houve={houveDesclassificacao} /> : null}
    </article>
  );
  const previaMoldura = previaAtual;

  function baixarEditor() {
    if (tipoDoc === "previsao") {
      gerarPrevisao();
      return;
    }
    if (!processo) return;
    if (tipoDoc === "capa") {
      const volumes: Record<string, number> = {};
      const numero = Number(numeroVolume);
      if (volumeCapa && (!Number.isInteger(numero) || numero < 1 || numero > 3999)) {
        setErroVolume("Informe o número do volume, de 1 a 3999.");
        return;
      }
      if (volumeCapa) volumes[processo.id] = numero;
      for (const capa of idsCapa) {
        if (!capa.volume) continue;
        const numeroExtra = Number(capa.numero);
        if (!Number.isInteger(numeroExtra) || numeroExtra < 1 || numeroExtra > 3999) {
          const nome = processos.find((item) => item.id === capa.id);
          setErroVolume(`Informe o volume de ${nome ? rotuloLista(nome) : "o processo adicional"}.`);
          return;
        }
        volumes[capa.id] = numeroExtra;
      }
      const juntos = [processo, ...idsCapa.map((capa) => processos.find((item) => item.id === capa.id)).filter((item): item is ProcessoAdmin => Boolean(item))];
      setErroVolume("");
      imprimirCapas(juntos, volumes);
      return;
    }
    if (tipoDoc === "extrato") {
      if (itensExtrato.some((item) => !item.fundamento.trim() || (item.contrato && !item.assinatura))) {
        setTermoAviso("Preencha o fundamento e, se for contrato, a data de assinatura.");
        return;
      }
      const prontos = itensExtrato
        .map((item) => ({
          processo: processos.find((candidato) => candidato.id === item.id) ?? (item.id === processo.id ? processo : null),
          fundamento: item.fundamento,
          assinatura: item.assinatura,
          contrato: item.contrato,
        }))
        .filter((item): item is { processo: ProcessoAdmin; fundamento: string; assinatura: string; contrato: boolean } => Boolean(item.processo));
      setTermoAviso("");
      baixarExtratos(prontos);
      return;
    }
    if (tipoDoc === "termo") {
      if (!termoTimbre || !termoAssinante || !termoFuncao.trim()) {
        setTermoAviso(termoAviso || "Escolha quem assina e a função. O timbrado é o da equipe.");
        return;
      }
      void baixarTermo(processo, termoTimbre, termoAssinante, termoFuncao.trim()).catch((err: unknown) => setTermoAviso(err instanceof Error ? err.message : "Não foi possível gerar o termo."));
      return;
    }
    if (tipoDoc === "parecer") {
      if (!termoTimbre || !parecerFundamento.trim() || !termoAssinante || !termoFuncao.trim()) {
        setTermoAviso(termoAviso || "Escolha o fundamento, quem assina e a função.");
        return;
      }
      void baixarParecer(processo, termoTimbre, parecerFundamento.trim(), termoAssinante, termoFuncao.trim()).catch((err: unknown) => setTermoAviso(err instanceof Error ? err.message : "Não foi possível gerar a solicitação."));
      return;
    }
    if (tipoDoc === "preco") {
      if (!termoTimbre || !parecerFundamento.trim() || !termoAssinante || !termoFuncao.trim() || !(processo.cotacoes ?? []).some((cotacao) => cotacao.fornecedores.length > 0)) {
        setPrecoErro(termoAviso || "Preencha a justificativa e vincule uma cotação.");
        return;
      }
      const marcadas = Object.entries(desclassificados).map(([indice, motivo]) => ({ indice: Number(indice), motivo: motivo.trim() }));
      if (houveDesclassificacao && (marcadas.length === 0 || marcadas.some((item) => !item.motivo))) {
        setPrecoErro("Selecione quem foi desclassificada e informe o motivo.");
        return;
      }
      const total = processo.cotacoes.flatMap((cotacao) => cotacao.fornecedores).length;
      if (houveDesclassificacao && marcadas.length >= total) {
        setPrecoErro("É preciso permanecer ao menos um fornecedor apto.");
        return;
      }
      setPrecoErro("");
      void baixarJustificativa(processo, termoTimbre, parecerFundamento.trim(), termoAssinante, termoFuncao.trim(), houveDesclassificacao ? marcadas : []).catch((err: unknown) => setTermoAviso(err instanceof Error ? err.message : "Não foi possível gerar a justificativa."));
    }
  }

  return (
    <div>
      {editorAberto && tipoDoc ? (
        <div className="flex h-[calc(100dvh-8.5rem)] flex-col overflow-hidden">
          <p className="shrink-0 text-sm text-ink">{catalogoDocs.find((item) => item.tipo === tipoDoc)?.rotulo}</p>
          <div className="mt-3 grid min-h-0 flex-1 items-stretch gap-4 overflow-hidden lg:grid-cols-2">
            <div className="min-h-0 overflow-y-auto overscroll-contain rounded-[1.75rem] border border-pine bg-paper/50 p-4">
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                  Processo
                  <select
                    value={processoId}
                    onChange={(evento) => {
                      const id = evento.target.value;
                      setProcessoId(id);
                      const alvo = ordenados.find((item) => item.id === id);
                      if (alvo && tipoDoc && tipoDoc !== "previsao") prepararDocumento(tipoDoc, alvo);
                      if (!alvo?.equipeId) {
                        setPrevisaoCidade("");
                        return;
                      }
                      void lerTimbradoEquipe({ data: alvo.equipeId })
                        .then((timbre) => mostrarTimbre(timbre))
                        .catch(() => mostrarTimbre(null));
                    }}
                    className={inputCls + " font-normal"}
                  >
                    {ordenados.map((item) => (
                      <option key={item.id} value={item.id}>{rotuloLista(item)}</option>
                    ))}
                  </select>
                </label>
                {tipoDoc === "previsao" && contador ? (
                  <p className="text-sm text-ink">{assinantePrevia} · {contador.funcao} · {contador.registro}</p>
                ) : null}
                {tipoDoc === "previsao" ? (
                  <>
                {dotacoes.map((linha, indice) => {
                  const achada = acharDotacao(linha.ficha);
                  return (
                    <div key={indice} className="rounded-xl border border-line bg-sheet p-3">
                      <div className="flex gap-2">
                        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-ink">
                          Ficha
                          <input value={linha.ficha} onChange={(evento) => setDotacoes((atual) => atual.map((item, ordem) => ordem === indice ? { ficha: evento.target.value } : item))} inputMode="numeric" autoComplete="off" placeholder="2" className={inputCls} />
                        </label>
                        {dotacoes.length > 1 ? (
                          <button type="button" onClick={() => setDotacoes((atual) => atual.filter((_, ordem) => ordem !== indice))} className="mt-6 h-11 rounded-xl border border-line px-3 text-sm text-seal">Tirar</button>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm text-ink">{achada ? achada.descricao : linha.ficha.trim() ? "Ficha não encontrada." : "A dotação aparece aqui."}</p>
                      {achada ? <p className="text-sm text-muted">{dotacaoDocumento(achada.conta)} — {achada.descricao}<br />{achada.fonte} — {achada.fonteNome}</p> : null}
                    </div>
                  );
                })}
                <button type="button" onClick={() => setDotacoes((atual) => [...atual, { ficha: "" }])} className="h-11 rounded-xl border border-line bg-sheet text-sm font-medium text-ink">Adicionar ficha</button>
                <button type="button" onClick={() => { setContadorEditando(true); setPrevisaoAberta(true); }} className="h-11 rounded-xl border border-line bg-sheet text-sm font-medium text-ink">Alterar cadastro do RT</button>
                <button type="button" onClick={() => { setErroDotacao(""); setFichaEditando(null); setListaDotacoesAberta(true); void listarDotacoes().then((lista) => { if (lista.length) setCatalogoDotacoes(lista.filter((item) => item.ficha <= 30)); }).catch((err: unknown) => setErroDotacao(err instanceof Error ? err.message : "Não foi possível abrir as dotações.")); }} className="h-11 rounded-xl border border-line bg-sheet text-sm font-medium text-ink">Lista de dotações</button>
                  </>
                ) : null}
                {tipoDoc === "capa" && processo ? (
                  <>
                    <ul className="flex flex-col gap-2 text-sm">
                      <li className="rounded-xl border border-line bg-sheet px-3 py-2 text-ink">{rotuloLista(processo)}</li>
                      {idsCapa.map((capa) => {
                        const item = processos.find((atual) => atual.id === capa.id);
                        if (!item) return null;
                        return (
                          <li key={capa.id} className="rounded-xl border border-line bg-sheet px-3 py-2 text-ink">
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 break-words">{rotuloLista(item)}</span>
                              <button type="button" onClick={() => setIdsCapa((atual) => atual.filter((valor) => valor.id !== capa.id))} className="shrink-0 text-xs font-medium text-seal">Remover</button>
                            </div>
                            <label className="mt-2 flex items-center gap-2 text-xs font-medium">
                              <input type="checkbox" checked={capa.volume} onChange={(evento) => setIdsCapa((atual) => atual.map((valor) => valor.id === capa.id ? { ...valor, volume: evento.target.checked, numero: evento.target.checked ? valor.numero : "" } : valor))} className="size-4 accent-pine" />
                              Tem volume
                            </label>
                            {capa.volume ? <input value={capa.numero} onChange={(evento) => setIdsCapa((atual) => atual.map((valor) => valor.id === capa.id ? { ...valor, numero: evento.target.value.replace(/\D/g, "").slice(0, 4) } : valor))} className={inputCls + " mt-2"} inputMode="numeric" placeholder="Número do volume" autoComplete="off" /> : null}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex gap-2">
                      <select value={capaEscolha} onChange={(evento) => setCapaEscolha(evento.target.value)} className={inputCls + " min-w-0 flex-1 font-normal"}>
                        <option value="">Adicionar outro processo</option>
                        {processos.filter((item) => item.id !== processo.id && !idsCapa.some((capa) => capa.id === item.id)).map((item) => (
                          <option key={item.id} value={item.id}>{rotuloLista(item)}</option>
                        ))}
                      </select>
                      <button type="button" disabled={!capaEscolha} onClick={() => { setIdsCapa((atual) => [...atual, { id: capaEscolha, volume: false, numero: "" }]); setCapaEscolha(""); }} className="inline-flex h-11 shrink-0 items-center rounded-xl border border-line bg-sheet px-3 text-sm font-medium text-ink disabled:opacity-50">Adicionar</button>
                    </div>
                    <label className="flex items-center gap-2 text-sm font-medium text-ink">
                      <input type="checkbox" checked={volumeCapa} onChange={(evento) => { setVolumeCapa(evento.target.checked); setErroVolume(""); if (!evento.target.checked) setNumeroVolume(""); }} className="size-4 accent-pine" />
                      Imprimir volume
                    </label>
                    {volumeCapa ? <input value={numeroVolume} onChange={(evento) => { setNumeroVolume(evento.target.value.replace(/\D/g, "").slice(0, 4)); setErroVolume(""); }} className={inputCls} inputMode="numeric" placeholder="Número do volume" autoComplete="off" /> : null}
                  </>
                ) : null}
                {tipoDoc === "extrato" ? (
                  <>
                    {itensExtrato.map((item) => {
                      const atual = processos.find((candidato) => candidato.id === item.id) ?? processo;
                      if (!atual) return null;
                      return (
                        <div key={item.id} className="rounded-xl border border-line bg-sheet p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-ink">{rotuloLista(atual)}</p>
                              <p className="text-xs text-muted">{item.contrato ? "Extrato de contrato" : "Extrato de aquisição"}</p>
                            </div>
                            {processo && item.id !== processo.id ? <button type="button" onClick={() => setItensExtrato((listaAtual) => listaAtual.filter((valor) => valor.id !== item.id))} className="shrink-0 text-xs font-medium text-seal">Remover</button> : null}
                          </div>
                          <label className="mt-3 flex flex-col gap-1 text-sm font-medium text-ink">
                            Fundamento legal
                            <select value={item.fundamento} onChange={(evento) => setItensExtrato((listaAtual) => listaAtual.map((valor) => valor.id === item.id ? { ...valor, fundamento: evento.target.value } : valor))} className={inputCls + " font-normal"}>
                              {fundamentosDoTipo(atual.tipo).length > 1 && <option value="">Selecione o fundamento legal</option>}
                              {fundamentosDoTipo(atual.tipo).map((opcao) => <option key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</option>)}
                            </select>
                          </label>
                          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-ink">
                            <input type="checkbox" checked={item.contrato} onChange={(evento) => setItensExtrato((listaAtual) => listaAtual.map((valor) => valor.id === item.id ? { ...valor, contrato: evento.target.checked } : valor))} className="size-4 accent-pine" />
                            É contrato
                          </label>
                          {item.contrato ? <input type="date" value={item.assinatura} onChange={(evento) => setItensExtrato((listaAtual) => listaAtual.map((valor) => valor.id === item.id ? { ...valor, assinatura: evento.target.value } : valor))} className={inputCls + " mt-3"} autoComplete="off" /> : null}
                        </div>
                      );
                    })}
                    <div className="flex gap-2">
                      <select value={extratoEscolha} onChange={(evento) => setExtratoEscolha(evento.target.value)} className={inputCls + " min-w-0 flex-1 font-normal"}>
                        <option value="">Adicionar outro processo</option>
                        {processos.filter((item) => !itensExtrato.some((valor) => valor.id === item.id)).map((item) => <option key={item.id} value={item.id}>{rotuloLista(item)}</option>)}
                      </select>
                      <button type="button" disabled={!extratoEscolha} onClick={() => { const escolhido = processos.find((item) => item.id === extratoEscolha); if (!escolhido) return; setItensExtrato((listaAtual) => [...listaAtual, { id: escolhido.id, fundamento: fundamentoInicial(escolhido.tipo), assinatura: escolhido.vigenciaInicio ?? "", contrato: extratoPadraoContrato(escolhido) }]); setExtratoEscolha(""); }} className="inline-flex h-11 shrink-0 items-center rounded-xl border border-line bg-sheet px-3 text-sm font-medium text-ink disabled:opacity-50">Adicionar</button>
                    </div>
                  </>
                ) : null}
                {(tipoDoc === "termo" || tipoDoc === "parecer" || tipoDoc === "preco") && processo ? (
                  <>
                    {tipoDoc === "preco" ? (
                      <label className="flex items-center gap-2 text-sm font-medium text-ink">
                        <input type="checkbox" checked={houveDesclassificacao} onChange={(evento) => { setHouveDesclassificacao(evento.target.checked); setDesclassificados({}); setPrecoErro(""); }} className="size-4 accent-pine" />
                        Houve desclassificação?
                      </label>
                    ) : null}
                    {tipoDoc === "preco" && houveDesclassificacao ? processo.cotacoes.flatMap((cotacao) => cotacao.fornecedores).map((fornecedor, ordem) => (
                      <div key={`${fornecedor.documento}-${ordem}`} className="rounded-xl border border-line bg-sheet px-3 py-2">
                        <label className="flex items-center gap-2 text-sm font-medium text-ink">
                          <input type="checkbox" checked={ordem in desclassificados} onChange={(evento) => setDesclassificados((atual) => { const proximo = { ...atual }; if (evento.target.checked) proximo[ordem] = atual[ordem] ?? ""; else delete proximo[ordem]; return proximo; })} className="size-4 accent-pine" />
                          {fornecedor.fornecedor} · {formatarReais(fornecedor.valorCentavos)}
                        </label>
                        {ordem in desclassificados ? <input value={desclassificados[ordem] ?? ""} onChange={(evento) => setDesclassificados((atual) => ({ ...atual, [ordem]: evento.target.value }))} className={inputCls + " mt-2"} placeholder="Motivo da desclassificação" autoComplete="off" /> : null}
                      </div>
                    )) : null}
                    {tipoDoc !== "termo" ? (
                      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                        Fundamento legal
                        <select value={parecerFundamento} onChange={(evento) => setParecerFundamento(evento.target.value)} className={inputCls + " font-normal"}>
                          {fundamentosDoTipo(processo.tipo).length > 1 && <option value="">Selecione o fundamento legal</option>}
                          {fundamentosDoTipo(processo.tipo).map((opcao) => <option key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</option>)}
                        </select>
                      </label>
                    ) : null}
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                      Quem assina
                      <select value={termoAssinante} onChange={(evento) => setTermoAssinante(evento.target.value)} className={inputCls + " font-normal"}>
                        <option value="">Selecione alguém da equipe</option>
                        {(equipes.find((equipe) => equipe.id === processo.equipeId)?.membros ?? []).map((membro) => <option key={membro.nome} value={membro.nome}>{membro.nome}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                      Função
                      <select value={termoFuncao} onChange={(evento) => setTermoFuncao(evento.target.value)} className={inputCls + " font-normal"}>
                        <option value="">Selecione a função</option>
                        <option>Agente de Contratações</option>
                        <option>Gerente Administrativo</option>
                        <option>Controladoria Geral</option>
                        <option>{termoTimbre?.linha2.trim() ? `Presidente da Câmara Municipal de ${termoTimbre.linha2.trim()}` : "Presidente da Câmara Municipal"}</option>
                      </select>
                    </label>
                  </>
                ) : null}
              </div>
              {previsaoDocErro || precoErro || erroVolume || termoAviso ? <p className="mt-3 text-sm text-seal">{previsaoDocErro || precoErro || erroVolume || termoAviso}</p> : null}
            </div>
            <div className="flex min-h-0 flex-col">
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-[1.75rem] border border-pine bg-sheet p-4">
                <button type="button" onClick={() => setPreviaCheia(true)} className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-lg text-ink" aria-label="Ver em tela cheia">
                  <Expand className="size-4" />
                </button>
                <EncaixePrevia>{previaMoldura}</EncaixePrevia>
              </div>
              <div className="mt-3 flex shrink-0 justify-end gap-2">
                <button type="button" onClick={baixarEditor} className="h-11 rounded-full bg-pine px-5 text-xs font-medium uppercase tracking-wide text-sheet">Baixar doc</button>
                <button type="button" onClick={() => { setEditorAberto(false); setPreviaCheia(false); setTipoDoc(null); }} className="h-11 rounded-full bg-pine px-5 text-xs font-medium uppercase tracking-wide text-sheet">Voltar</button>
              </div>
            </div>
          </div>
          {listaDotacoesAberta ? (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-paper px-4 py-6">
              <div className="mx-auto max-w-3xl rounded-[1.75rem] border border-pine bg-sheet p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-xl text-ink">Dotações</h3>
                  <button type="button" onClick={() => { setListaDotacoesAberta(false); setFichaEditando(null); }} className="grid size-10 place-items-center rounded-xl bg-pine text-sheet" aria-label="Fechar lista de dotações"><X className="size-4" /></button>
                </div>
                <p className="mt-1 text-sm text-muted">Até a ficha 30. Edite uma de cada vez.</p>
                {erroDotacao ? <p className="mt-3 text-sm text-seal">{erroDotacao}</p> : null}
                <ul className="mt-4 flex flex-col gap-2">
                  {catalogoDotacoes.filter((item) => item.ficha <= 30).map((item) => (
                    <li key={item.ficha} className="rounded-xl border border-line bg-paper/40 px-3 py-3">
                      {fichaEditando === item.ficha && rascunhoDotacao ? (
                        <div className="flex flex-col gap-2">
                          <p className="text-sm font-medium text-ink">Ficha {fichaDocumento(item.ficha)}</p>
                          <input value={rascunhoDotacao.descricao} onChange={(evento) => setRascunhoDotacao({ ...rascunhoDotacao, descricao: evento.target.value })} className={inputCls} placeholder="Descrição" autoComplete="off" />
                          <input value={rascunhoDotacao.conta} onChange={(evento) => setRascunhoDotacao({ ...rascunhoDotacao, conta: evento.target.value })} className={inputCls} placeholder="Dotação" autoComplete="off" />
                          <input value={rascunhoDotacao.fonte} onChange={(evento) => setRascunhoDotacao({ ...rascunhoDotacao, fonte: evento.target.value })} className={inputCls} placeholder="Fonte" autoComplete="off" />
                          <input value={rascunhoDotacao.fonteNome} onChange={(evento) => setRascunhoDotacao({ ...rascunhoDotacao, fonteNome: evento.target.value })} className={inputCls} placeholder="Nome da fonte" autoComplete="off" />
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setFichaEditando(null)} className="h-10 rounded-xl border border-line px-3 text-sm text-ink">Cancelar</button>
                            <button type="button" onClick={() => { const salva = rascunhoDotacao; setCatalogoDotacoes((atual) => atual.map((linha) => linha.ficha === salva.ficha ? salva : linha)); setFichaEditando(null); setErroDotacao(""); void salvarDotacao({ data: salva }).catch((err: unknown) => setErroDotacao(err instanceof Error ? err.message : "Não foi possível salvar a dotação.")); }} className="h-10 rounded-xl bg-pine px-3 text-sm font-medium text-sheet">Salvar</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">Ficha {fichaDocumento(item.ficha)} · {item.descricao}</p>
                            <p className="text-xs text-muted">{item.conta}</p>
                            <p className="text-xs text-muted">{item.fonte} — {item.fonteNome}</p>
                          </div>
                          <button type="button" onClick={() => { setFichaEditando(item.ficha); setRascunhoDotacao({ ...item }); setErroDotacao(""); }} className="shrink-0 text-sm font-medium text-pine">Editar</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
          {previaCheia ? (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-paper px-4 py-6">
              <button type="button" onClick={() => setPreviaCheia(false)} className="fixed right-4 top-4 z-10 grid size-10 place-items-center rounded-xl bg-pine text-sheet" aria-label="Fechar tela cheia">
                <X className="size-4" />
              </button>
              <div className="mx-auto max-w-3xl rounded-[1.75rem] border border-pine bg-sheet p-6">{previaMoldura}</div>
            </div>
          ) : null}
        </div>
      ) : (
        <>
      <h2 className="font-display text-2xl text-ink">Documentos</h2>
      <p className="mt-1 text-sm text-muted">Escolha o documento. Arraste os botões para organizar.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {botoes.map((botao) => (
          <button
            key={botao.tipo}
            type="button"
            draggable
            onDragStart={(evento) => {
              docArrastado.current = botao.tipo;
              ignorarCliqueDoc.current = true;
              evento.dataTransfer.effectAllowed = "move";
              evento.dataTransfer.setData("text/plain", botao.tipo);
            }}
            onDragOver={(evento) => {
              evento.preventDefault();
              evento.dataTransfer.dropEffect = "move";
            }}
            onDrop={(evento) => {
              evento.preventDefault();
              soltarDocumento(botao.tipo);
            }}
            onDragEnd={() => {
              window.setTimeout(() => {
                ignorarCliqueDoc.current = false;
              }, 80);
            }}
            onClick={() => {
              if (ignorarCliqueDoc.current) return;
              if (botao.tipo !== "previsao" && ordenados.length === 0) return;
              abrirTipo(botao.tipo);
            }}
            className={"flex aspect-square cursor-grab flex-col items-center justify-center gap-3 rounded-2xl bg-pine px-3 text-center text-sm font-medium text-sheet active:cursor-grabbing" + (botao.tipo !== "previsao" && ordenados.length === 0 ? " opacity-50" : "")}
          >
            {botao.icone}
            <span className="text-balance leading-tight">{botao.rotulo}</span>
          </button>
        ))}
      </div>
      {ordenados.length === 0 ? <p className="mt-4 text-sm text-muted">Não há processo para gerar documento.</p> : null}
        </>
      )}
      <Dialog.Root open={previsaoAberta} onOpenChange={setPrevisaoAberta}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/40" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-30 max-h-[85vh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2">
            <Dialog.Title className="font-display text-2xl text-ink">Previsão de Recurso Orçamentários</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted">Quem assina pode ser servidor próprio ou o contador do contrato terceirizado.</Dialog.Description>
            {contadorSalvando ? (
              <p className="mt-4 text-sm text-muted">Carregando cadastro…</p>
            ) : contador && !contadorEditando ? (
              <div className="mt-4 rounded-xl border border-line bg-paper px-3 py-3 text-sm text-ink">
                <p className="text-muted">{contador.tipo === "terceirizado" ? "Terceirizado" : "Servidor próprio"}</p>
                <p className="font-medium">{contador.nome}</p>
                {contador.tipo === "terceirizado" ? <p>CNPJ {contador.documento}</p> : null}
                {contador.tipo === "terceirizado" && contador.nomeRt ? <p>RT {contador.nomeRt}</p> : null}
                <p>{contador.funcao}</p>
                <p>Registro {contador.registro}</p>
                <p className="mt-1 text-muted">{contador.tipo === "terceirizado" ? "Contrato até" : "Cadastrado até"} {formatDate(contador.validoAte)}.</p>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setContadorTipo("proprio")} className={"h-11 rounded-xl border text-sm font-medium " + (contadorTipo === "proprio" ? "border-pine bg-pine text-sheet" : "border-line text-ink")}>Servidor próprio</button>
                  <button type="button" onClick={() => setContadorTipo("terceirizado")} className={"h-11 rounded-xl border text-sm font-medium " + (contadorTipo === "terceirizado" ? "border-pine bg-pine text-sheet" : "border-line text-ink")}>Terceirizado</button>
                </div>
                {contadorTipo === "terceirizado" ? (
                  <>
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                      Processo
                      <select
                        value={contadorProcesso}
                        onChange={(evento) => {
                          const id = evento.target.value;
                          const item = ordenados.find((processo) => processo.id === id);
                          setContadorProcesso(id);
                          setContadorNome(item?.contratado.trim() ?? "");
                          setContadorDocumento(item?.documento.trim() ?? "");
                          setContadorAte(item?.vigenciaFim ?? "");
                        }}
                        className={inputCls + " font-normal"}
                      >
                        <option value="">Selecione o processo</option>
                        {ordenados.filter((item) => item.contratado.trim() && item.vigenciaFim).map((item) => (
                          <option key={item.id} value={item.id}>{rotuloLista(item)}</option>
                        ))}
                      </select>
                    </label>
                    <div className="rounded-xl border border-line bg-paper px-3 py-3 text-sm text-ink">
                      <p>{contadorNome || "Nome do contrato"}</p>
                      <p>{contadorDocumento ? `CNPJ ${contadorDocumento}` : "CNPJ do contrato"}</p>
                      <p>{contadorAte ? `Contrato até ${formatDate(contadorAte)}` : "Data final do contrato"}</p>
                    </div>
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                      Nome do RT
                      <input value={contadorRt} onChange={(evento) => setContadorRt(evento.target.value)} autoComplete="off" className={inputCls} />
                    </label>
                  </>
                ) : (
                  <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                    Nome
                    <input value={contadorNome} onChange={(evento) => setContadorNome(evento.target.value)} autoComplete="off" className={inputCls} />
                  </label>
                )}
                <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                  Função
                  <input value={contadorFuncao} onChange={(evento) => setContadorFuncao(evento.target.value)} autoComplete="off" className={inputCls} placeholder="Contador" />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                  Registro do conselho
                  <input value={contadorRegistro} onChange={(evento) => setContadorRegistro(evento.target.value)} autoComplete="off" className={inputCls} placeholder="CRC" />
                </label>
                {contadorTipo === "proprio" ? (
                  <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                    Válido até
                    <input type="date" value={contadorAte} min={todayIso()} onChange={(evento) => setContadorAte(evento.target.value)} autoComplete="off" className={inputCls} />
                  </label>
                ) : null}
              </div>
            )}
            {contadorErro ? <p className="mt-3 text-sm text-seal">{contadorErro}</p> : null}
            <div className="mt-4 flex gap-2">
              <Dialog.Close type="button" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-line text-sm font-medium">Fechar</Dialog.Close>
              {contador && !contadorEditando ? (
                <button type="button" onClick={() => setContadorEditando(true)} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-pine text-sm font-medium text-sheet">Alterar</button>
              ) : (
                <button
                  type="button"
                  disabled={contadorSalvando}
                  onClick={() => {
                    setContadorErro("");
                    setContadorSalvando(true);
                    void salvarContadorPrevisao({
                      data: {
                        tipo: contadorTipo,
                        nome: contadorNome,
                        funcao: contadorFuncao,
                        registro: contadorRegistro,
                        validoAte: contadorAte,
                        processoId: contadorTipo === "terceirizado" ? contadorProcesso : "",
                        documento: contadorTipo === "terceirizado" ? contadorDocumento : "",
                        nomeRt: contadorTipo === "terceirizado" ? contadorRt : "",
                      },
                    })
                      .then((salvo) => {
                        setContador(salvo);
                        setContadorEditando(false);
                      })
                      .catch((err: unknown) => setContadorErro(err instanceof Error ? err.message : "Não foi possível salvar o cadastro."))
                      .finally(() => setContadorSalvando(false));
                  }}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-pine text-sm font-medium text-sheet disabled:opacity-50"
                >
                  Salvar
                </button>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function ControlePecas({
  titulo,
  nota,
  linhas,
  onAnotar,
  onAdicionar,
}: {
  titulo: string;
  nota: string;
  linhas: LinhaControle[];
  onAnotar?: (linha: LinhaControle, dados: { destino: string; desativada: boolean }) => void;
  onAdicionar?: (dados: { numero: number; ano: number; referencia: string }) => void;
}) {
  const anos = [...new Set(linhas.map((linha) => linha.ano))].sort((a, b) => b - a);
  const [anoEscolhido, setAnoEscolhido] = useState<number | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [numeroNovo, setNumeroNovo] = useState("");
  const [anoNovo, setAnoNovo] = useState(String(new Date().getFullYear()));
  const [referenciaNova, setReferenciaNova] = useState("");
  const [erroNova, setErroNova] = useState("");
  const ano = anoEscolhido != null && anos.includes(anoEscolhido) ? anoEscolhido : anos[0];
  const visiveis = linhas.filter((linha) => linha.ano === ano);
  function adicionar() {
    const numero = Number(numeroNovo);
    const anoInformado = Number(anoNovo);
    if (!Number.isInteger(numero) || numero < 1) {
      setErroNova("Informe o número da comunicação.");
      return;
    }
    if (!Number.isInteger(anoInformado) || anoInformado < 2000 || anoInformado > 2100) {
      setErroNova("Informe o ano.");
      return;
    }
    if (referenciaNova.trim().length < 2) {
      setErroNova("Informe a referência.");
      return;
    }
    setErroNova("");
    onAdicionar?.({ numero, ano: anoInformado, referencia: referenciaNova.trim() });
    setNumeroNovo("");
    setReferenciaNova("");
    setAbrindo(false);
  }
  return (
    <div className="rounded-2xl border border-line bg-sheet p-4">
      <h2 className="font-display text-2xl text-ink">{titulo}</h2>
      <p className="mt-1 text-sm text-muted">{nota}</p>
      {onAdicionar ? (
        <div className="mt-3">
          {abrindo ? (
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <input value={numeroNovo} onChange={(evento) => setNumeroNovo(evento.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="Número" autoComplete="off" className="h-11 rounded-xl border border-line bg-sheet px-3 text-sm text-ink" />
                <input value={anoNovo} onChange={(evento) => setAnoNovo(evento.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="Ano" autoComplete="off" className="h-11 rounded-xl border border-line bg-sheet px-3 text-sm text-ink" />
                <input value={referenciaNova} onChange={(evento) => setReferenciaNova(evento.target.value)} placeholder="Referência" autoComplete="off" className="h-11 rounded-xl border border-line bg-sheet px-3 text-sm text-ink" />
              </div>
              {erroNova ? <p className="text-sm text-seal">{erroNova}</p> : null}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setAbrindo(false); setErroNova(""); }} className="h-10 rounded-xl border border-line px-3 text-sm text-ink">Cancelar</button>
                <button type="button" onClick={adicionar} className="h-10 rounded-xl bg-pine px-3 text-sm font-medium text-sheet">Salvar</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAbrindo(true)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-pine px-3 text-sm font-medium text-sheet">
              <Plus className="size-4" />
              Adicionar C.I. sem processo
            </button>
          )}
        </div>
      ) : null}
      {anos.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {anos.map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setAnoEscolhido(opcao)}
              className={
                "inline-flex h-9 items-center rounded-full px-3 text-sm font-medium " +
                (opcao === ano ? "bg-ink text-sheet" : "border border-line bg-paper text-ink")
              }
            >
              {opcao}
            </button>
          ))}
        </div>
      )}
      {visiveis.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nada lançado ainda.</p>
      ) : (
        <>
          <ul className="mt-4 flex flex-col gap-2 md:hidden">
            {visiveis.map((linha) => (
              <li key={`${linha.ano}-${linha.numero}`} className="rounded-xl border border-line bg-paper p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <NumeroControle linha={linha} />
                  {onAnotar && <MenuComunicacao linha={linha} onAnotar={onAnotar} />}
                </div>
                <p className="mt-1 text-ink">
                  {linha.falta && linha.destino ? (
                    <>
                      <span className="font-medium">{linha.destino}</span>
                      <span className="mt-0.5 block text-xs text-muted">Não lançada em processo administrativo</span>
                    </>
                  ) : linha.falta ? (
                    "Não lançada"
                  ) : (
                    linha.referencia || "Sem referência"
                  )}
                </p>
                {linha.destino && !linha.falta ? <p className="mt-1 text-muted">Para: {linha.destino}</p> : null}
                {!linha.falta && <p className="mt-1 text-muted">Processo {linha.processo}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-4 hidden md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2 pr-3 font-medium">Número</th>
                  <th className="py-2 pr-3 font-medium">Referência</th>
                  <th className="py-2 pr-3 font-medium">Processo</th>
                  {onAnotar ? <th className="w-12 py-2 font-medium"><span className="sr-only">Ações</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {visiveis.map((linha) => (
                  <tr key={`${linha.ano}-${linha.numero}`} className="border-b border-line">
                    <td className="py-2 pr-3 font-medium text-ink">
                      <NumeroControle linha={linha} />
                    </td>
                    <td className="py-2 pr-3 text-ink">
                      {linha.falta && linha.destino ? (
                        <>
                          <span className="font-medium">{linha.destino}</span>
                          <span className="mt-0.5 block text-xs font-normal text-muted">Não lançada em processo administrativo</span>
                        </>
                      ) : (
                        <>
                          {linha.falta ? "Não lançada" : linha.referencia || "Sem referência"}
                          {linha.destino ? <span className="block text-xs text-muted">Para: {linha.destino}</span> : null}
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-ink">{linha.falta ? "—" : linha.processo}</td>
                    {onAnotar ? (
                      <td className="py-2 text-right">
                        <MenuComunicacao linha={linha} onAnotar={onAnotar} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function NumeroControle({ linha }: { linha: LinhaControle }) {
  return (
    <span className="inline-flex items-center gap-2">
      {linha.desativada ? (
        <Ban className="size-4 shrink-0 text-seal" aria-label="Desativada" />
      ) : linha.falta && !linha.destino ? (
        <TriangleAlert className="size-4 shrink-0 text-brass" aria-label="Não lançada" />
      ) : null}
      {formatarPeca(linha.numero, linha.ano)}
    </span>
  );
}

function ListaPagamentos({
  pagamentos,
  onSalvar,
  onRemover,
  onReordenar,
}: {
  pagamentos: ProcessoAdmin["pagamentos"];
  onSalvar: (pagamentoId: string, data: string, valor: string) => void;
  onRemover: (pagamentoId: string) => void;
  onReordenar: (origemId: string, destinoId: string) => void;
}) {
  const [sobre, setSobre] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const origem = useRef<string | null>(null);

  function soltar(destino: string) {
    const id = origem.current;
    origem.current = null;
    setSobre(null);
    if (id) onReordenar(id, destino);
  }

  return (
    <div>
      {pagamentos.length > 1 ? <p className="text-xs text-muted">Arraste para organizar.</p> : null}
      <ul className="mt-1 max-h-24 overflow-y-auto text-sm">
      {[...pagamentos].filter((item) => !item.invalido).sort((a, b) => (!a.data || !b.data ? (a.data ? -1 : b.data ? 1 : 0) : b.data.localeCompare(a.data))).map((item) => (
        <li
          key={item.id}
          data-pagamento={item.id}
          className={"flex h-8 shrink-0 items-center justify-between gap-2 rounded-lg px-1 " + (sobre === item.id ? "bg-pine-soft" : "")}
        >
          <button
            type="button"
            aria-label="Arrastar pagamento"
            className="grid size-8 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing"
            onPointerDown={(evento) => {
              origem.current = item.id;
              evento.currentTarget.setPointerCapture(evento.pointerId);
              evento.stopPropagation();
            }}
            onPointerMove={(evento) => {
              if (!origem.current) return;
              const alvo = document.elementFromPoint(evento.clientX, evento.clientY)?.closest("[data-pagamento]");
              setSobre(alvo?.getAttribute("data-pagamento") ?? null);
            }}
            onPointerUp={(evento) => {
              const alvo = document.elementFromPoint(evento.clientX, evento.clientY)?.closest("[data-pagamento]");
              soltar(alvo?.getAttribute("data-pagamento") ?? item.id);
            }}
            onPointerCancel={() => {
              origem.current = null;
              setSobre(null);
            }}
          >
            <GripVertical className="size-4" />
          </button>
          <span className="min-w-0 flex-1 truncate text-ink">
            {item.data ? formatDate(item.data) : "Sem data"}
            {item.fornecedorNome ? ` · ${item.fornecedorNome}` : ""}
            {item.descricao ? ` · ${item.descricao}` : ""}
            <span className="ml-2 font-medium">{formatarReais(item.valorCentavos)}</span>
          </span>
          <button
            type="button"
            onClick={() => setEditando((atual) => (atual === item.id ? null : item.id))}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted"
            aria-label="Ações do pagamento"
            aria-expanded={editando === item.id}
          >
            <MoreVertical className="size-4" />
          </button>
        </li>
      ))}
      </ul>
      {pagamentos.filter((item) => item.id === editando && !item.invalido).map((item) => (
        <EditorPagamento
          key={item.id}
          pagamento={item}
          onSalvar={(data, valor) => {
            onSalvar(item.id, data, valor);
            setEditando(null);
          }}
          onRemover={() => {
            onRemover(item.id);
            setEditando(null);
          }}
        />
      ))}
    </div>
  );
}

function EditorPagamento({
  pagamento,
  onSalvar,
  onRemover,
}: {
  pagamento: { data: string; valorCentavos: number };
  onSalvar: (data: string, valor: string) => void;
  onRemover: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [data, setData] = useState(pagamento.data);
  const [valor, setValor] = useState(centavosParaCampo(pagamento.valorCentavos));
  return (
    <div className="mt-2 rounded-xl border border-line bg-sheet p-3" onKeyDown={(evento) => evento.stopPropagation()}>
      <p className="text-sm font-medium text-ink">Editar lançamento</p>
      <label className="mt-2 block text-xs font-medium text-ink">
        Data
        <input type="date" value={data} onChange={(evento) => setData(evento.target.value)} className={`${inputCls} mt-1`} />
      </label>
      <label className="mt-2 block text-xs font-medium text-ink">
        Valor
        <input value={valor} onChange={(evento) => setValor(mascaraReais(evento.target.value))} className={`${inputCls} mt-1`} inputMode="decimal" placeholder="0,00" />
      </label>
      <button
        type="button"
        onClick={() => onSalvar(data, valor)}
        className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-lg bg-pine text-sm font-medium text-sheet"
      >
        Salvar
      </button>
      {confirmar ? (
        <div className="mt-3">
          <p className="text-sm text-ink">Remover este lançamento?</p>
          <button
            type="button"
            onClick={() => {
              onRemover();
              setConfirmar(false);
            }}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg bg-seal text-sm font-medium text-sheet"
          >
            Remover
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmar(true)} className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg text-sm font-medium text-seal">
          Remover lançamento
        </button>
      )}
    </div>
  );
}

function MenuComunicacao({
  linha,
  onAnotar,
}: {
  linha: LinhaControle;
  onAnotar: (linha: LinhaControle, dados: { destino: string; desativada: boolean }) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [destino, setDestino] = useState(linha.destino);
  useEffect(() => setDestino(linha.destino), [linha.destino]);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((valor) => !valor)}
        className="grid size-9 place-items-center rounded-lg text-muted"
        aria-label={`Ações da comunicação ${formatarPeca(linha.numero, linha.ano)}`}
        aria-expanded={aberto}
      >
        <MoreVertical className="size-4" />
      </button>
      {aberto && (
        <div className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-line bg-sheet p-3 shadow-lg">
          <label className="block text-xs font-medium text-ink">
            Para onde foi
            <input
              value={destino}
              onChange={(evento) => setDestino(evento.target.value)}
              className={`${inputCls} mt-1`}
              placeholder="Destino"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              onAnotar(linha, { destino, desativada: linha.desativada });
              setAberto(false);
            }}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg bg-pine text-sm font-medium text-sheet"
          >
            Salvar
          </button>
          <button
            type="button"
            onClick={() => {
              onAnotar(linha, { destino, desativada: !linha.desativada });
              setAberto(false);
            }}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg border border-line text-sm font-medium text-ink"
          >
            {linha.desativada ? "Reativar" : "Desativar"}
          </button>
        </div>
      )}
    </div>
  );
}

function ControleSetores({
  grupos,
}: {
  grupos: { origem: string; itens: { numero: number; ano: number; referencia: string; processo: string }[] }[];
}) {
  const anos = [...new Set(grupos.flatMap((grupo) => grupo.itens.map((item) => item.ano)))].sort((a, b) => b - a);
  const [anoEscolhido, setAnoEscolhido] = useState<number | null>(null);
  const ano = anoEscolhido != null && anos.includes(anoEscolhido) ? anoEscolhido : anos[0];
  const visiveis = grupos
    .map((grupo) => ({ origem: grupo.origem, itens: grupo.itens.filter((item) => item.ano === ano) }))
    .filter((grupo) => grupo.itens.length > 0);
  return (
    <div className="rounded-2xl border border-line bg-sheet p-4">
      <h2 className="font-display text-2xl text-ink">Comunicações Internas - Setores</h2>
      <p className="mt-1 text-sm text-muted">As comunicações que não são da Gerência Administrativa, juntas por setor.</p>
      {anos.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {anos.map((opcao) => (
            <button
              key={opcao}
              type="button"
              onClick={() => setAnoEscolhido(opcao)}
              className={
                "inline-flex h-9 items-center rounded-full px-3 text-sm font-medium " +
                (opcao === ano ? "bg-ink text-sheet" : "border border-line bg-paper text-ink")
              }
            >
              {opcao}
            </button>
          ))}
        </div>
      )}
      {visiveis.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nenhuma comunicação de outros setores.</p>
      ) : (
        <div className="mt-4">
          <ul className="flex flex-col gap-4 md:hidden">
            {visiveis.map((grupo) => (
              <li key={grupo.origem}>
                <p className="text-sm font-medium text-ink">{grupo.origem}</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {grupo.itens.map((item) => (
                    <li key={`${grupo.origem}-${item.ano}-${item.numero}-${item.processo}`} className="rounded-xl border border-line bg-paper p-3 text-sm">
                      <p className="font-medium text-ink">{formatarPeca(item.numero, item.ano)}</p>
                      <p className="mt-1 text-ink">{item.referencia || "Sem referência"}</p>
                      <p className="mt-1 text-muted">Processo {item.processo}</p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-[7.5rem]" />
                <col />
                <col className="w-[8.5rem]" />
              </colgroup>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2 pr-3 font-medium">Número</th>
                  <th className="py-2 pr-3 font-medium">Referência</th>
                  <th className="py-2 font-medium">Processo</th>
                </tr>
              </thead>
              {visiveis.map((grupo) => (
                <tbody key={grupo.origem}>
                  <tr>
                    <td colSpan={3} className="pt-4 pb-1 font-medium text-ink">
                      {grupo.origem}
                    </td>
                  </tr>
                  {grupo.itens.map((item) => (
                    <tr key={`${grupo.origem}-${item.ano}-${item.numero}-${item.processo}`} className="border-b border-line">
                      <td className="py-2 pr-3 font-medium text-ink">{formatarPeca(item.numero, item.ano)}</td>
                      <td className="py-2 pr-3 text-ink">{item.referencia || "Sem referência"}</td>
                      <td className="py-2 text-ink">{item.processo}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function numerarPagamentos(pagamentos: ProcessoAdmin["pagamentos"]) {
  const temNumero = pagamentos.some((item) => item.numero);
  let seq = 0;
  const numerados = pagamentos.map((item) => {
    if (item.numero) return item;
    seq += 1;
    if (!temNumero) return { ...item, numero: seq };
    while (pagamentos.some((outro) => outro.numero === seq)) seq += 1;
    return { ...item, numero: seq };
  });
  if (!temNumero) return numerados;
  const ocupados = new Set(numerados.map((item) => item.numero));
  const maior = Math.max(0, ...numerados.map((item) => item.numero ?? 0));
  const buracos: ProcessoAdmin["pagamentos"] = [];
  for (let numero = 1; numero < maior; numero += 1) {
    if (ocupados.has(numero)) continue;
    buracos.push({ id: `buraco-${numero}`, data: "", valorCentavos: 0, descricao: "", numero, invalido: true });
  }
  return [...numerados, ...buracos];
}

function MenuInverter({ podeCima, podeBaixo, onInverter }: { podeCima: boolean; podeBaixo: boolean; onInverter: (lado: "cima" | "baixo") => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((atual) => !atual)}
        className="grid size-8 place-items-center rounded-lg text-muted"
        aria-label="Inverter número"
        aria-expanded={aberto}
      >
        <Repeat2 className="size-4" />
      </button>
      {aberto && (
        <div className="absolute right-0 z-30 mt-1 w-52 rounded-xl border border-line bg-sheet p-3 text-left shadow-lg">
          <p className="text-sm text-ink">Inverter o número com</p>
          <button
            type="button"
            disabled={!podeCima}
            onClick={() => {
              onInverter("cima");
              setAberto(false);
            }}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg border border-line text-sm font-medium text-ink disabled:opacity-40"
          >
            O de cima
          </button>
          <button
            type="button"
            disabled={!podeBaixo}
            onClick={() => {
              onInverter("baixo");
              setAberto(false);
            }}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg border border-line text-sm font-medium text-ink disabled:opacity-40"
          >
            O de baixo
          </button>
        </div>
      )}
    </div>
  );
}

function MenuInvalidarNumero({ onInvalidar }: { onInvalidar: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="relative flex justify-end">
      <button
        type="button"
        onClick={() => setAberto((atual) => !atual)}
        className="grid size-8 place-items-center rounded-lg text-muted"
        aria-label="Ações do número"
        aria-expanded={aberto}
      >
        <MoreVertical className="size-4" />
      </button>
      {aberto && (
        <div className="absolute right-0 z-30 mt-8 w-64 rounded-xl border border-line bg-sheet p-3 text-left shadow-lg">
          <p className="text-sm text-ink">O pagamento deste número passa para o próximo, e os seguintes também.</p>
          <button
            type="button"
            onClick={() => {
              onInvalidar();
              setAberto(false);
            }}
            className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-lg bg-seal text-sm font-medium text-sheet"
          >
            Invalidar número
          </button>
        </div>
      )}
    </div>
  );
}

function RelatorioPagamentos({
  processos,
  onInvalidar,
  onInverter,
  onArrastar,
}: {
  processos: ProcessoAdmin[];
  onInvalidar: (processoId: string, pagamentoId: string) => void;
  onInverter: (processoId: string, pagamentoId: string, lado: "cima" | "baixo") => void;
  onArrastar: (processoId: string, origemId: string, destinoId: string) => void;
}) {
  const [id, setId] = useState("");
  const [sobre, setSobre] = useState<string | null>(null);
  const origem = useRef<string | null>(null);
  const opcoes = [...processos]
    .filter((item) => !tipoSimples(item.tipo) && item.status !== "cancelado")
    .sort((a, b) => (a.numeroAno ?? 0) - (b.numeroAno ?? 0) || a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));
  const escolhido = opcoes.find((item) => item.id === id) ?? null;
  const sequencia = Boolean(escolhido && !tipoSimples(escolhido.tipo) && escolhido.pagamentos.length > 0);
  const pagamentos = sequencia
    ? numerarPagamentos(escolhido!.pagamentos).sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0))
    : escolhido?.valorMensalCentavos != null
      ? [{ id: "mensal", data: escolhido.vigenciaInicio ?? escolhido.dataInicio, valorCentavos: escolhido.valorMensalCentavos, descricao: "" }]
      : escolhido?.valorTotalCentavos != null
        ? [{ id: "total", data: escolhido.encerramento || escolhido.vigenciaInicio || escolhido.dataInicio, valorCentavos: escolhido.valorTotalCentavos, descricao: "" }]
        : [];
  const nomeRetencao =
    rotuloRetencao(escolhido?.retencaoTipo) ||
    pagamentos.reduce((nome, item) => nome || ("retencaoTipo" in item ? rotuloRetencao(item.retencaoTipo) : ""), "");
  const mostraFornecedor = Boolean(escolhido?.contratado.trim() && escolhido.contratado2.trim()) || pagamentos.some((item) => "fornecedorNome" in item && item.fornecedorNome);
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-sheet p-4">
      <h2 className="font-display text-2xl text-ink">Pagamentos</h2>
      <p className="mt-1 text-sm text-muted">Entram todos os processos que podem ter pagamento, exceto doação, outros e cancelados. Nos por demanda, a ordem é a do lançamento.</p>
      <div className="mt-4 max-w-xl">
        <Campo label="Processo">
          <select value={id} onChange={(evento) => setId(evento.target.value)} className={inputCls}>
            <option value="">Selecione o processo</option>
            {opcoes.map((item) => (
              <option key={item.id} value={item.id}>
                {rotuloNumero(item.numero, item.numeroAno)} · {rotuloTipo(item.tipo, item.tipoNumero, item.tipoAno)}
                {item.contratado ? ` · ${item.contratado}` : ""}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      {escolhido && (
        <article className="relatorio-folha mt-4 rounded-2xl border border-line bg-sheet p-4 md:p-6">
          <div className="no-print mb-4">
            <BotaoRelatorio rotulo="Imprimir" />
          </div>
          <Timbrado />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-pine">Processos administrativos</p>
              <h2 className="font-display text-2xl text-ink sm:text-3xl">Processo · {rotuloNumero(escolhido.numero, escolhido.numeroAno)}</h2>
              <p className="mt-1 text-sm text-muted">{rotuloTipo(escolhido.tipo, escolhido.tipoNumero, escolhido.tipoAno)}{escolhido.contratado ? ` · ${escolhido.contratado}` : ""}</p>
            </div>
          </div>
          <dl className="relatorio-ficha mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
            <Info rotulo="Número do processo" valor={escolhido.numero ? rotuloNumero(escolhido.numero, escolhido.numeroAno) : "—"} />
            <Info rotulo="Número do tipo" valor={escolhido.tipoNumero != null ? `${String(escolhido.tipoNumero).padStart(2, "0")}/${escolhido.tipoAno ?? ""}` : "—"} />
            <Info rotulo="Referência" valor={escolhido.referencia || "—"} />
            <Info rotulo="Status" valor={statusAdminLabel(escolhido.status)} />
            <Info rotulo="Objeto" valor={escolhido.objeto || "—"} largo justificar />
            <Info rotulo="Comunicação interna" valor={escolhido.ciNumero != null ? formatarPeca(escolhido.ciNumero, escolhido.ciAno) : "—"} />
            <Info rotulo="Origem da CI" valor={escolhido.ciOrigem || "—"} />
            <Info rotulo="Parecer" valor={escolhido.parecerNa ? "N/A" : escolhido.parecerNumero != null ? formatarPeca(escolhido.parecerNumero, escolhido.parecerAno) : "—"} />
            <Info rotulo="Início" valor={tipoSimples(escolhido.tipo) ? "—" : formatDate(escolhido.dataInicio)} />
            <Info rotulo="Prazo" valor={escolhido.previsaoEtapa ? textoPrazo(escolhido.previsaoEtapa) : "—"} />
            <Info rotulo="Encerramento" valor={tipoSimples(escolhido.tipo) ? "—" : formatDate(escolhido.encerramento)} />
            <Info rotulo="Contratado ou fornecedor" valor={escolhido.contratado || "—"} />
            <Info rotulo="CPF ou CNPJ" valor={escolhido.documento || "—"} />
            {escolhido.contratado2 ? (
              <>
                <Info rotulo="Segundo contratado ou fornecedor" valor={escolhido.contratado2} />
                <Info rotulo="CPF ou CNPJ" valor={escolhido.documento2 || "—"} />
              </>
            ) : null}
            <Info rotulo="Vigência" valor={escolhido.vigenciaInicio ? `${formatDate(escolhido.vigenciaInicio)} a ${escolhido.vigenciaFim ? formatDate(escolhido.vigenciaFim) : "—"}` : "—"} largo />
            {perfilContratacao(escolhido.status).contratado && !perfilContratacao(escolhido.status).fim ? (
              <Info rotulo="Valor Homologado" valor={formatarReais(escolhido.valorTotalCentavos)} />
            ) : (
              <>
                <Info rotulo={escolhido.pagamentoDemanda || escolhido.possuiContrato ? "Valor anual" : "Valor da contratação"} valor={formatarReais(escolhido.valorTotalCentavos)} />
                <Info rotulo="Valor mensal" valor={formatarReais(escolhido.pagamentoDemanda ? somaPagamentos(escolhido.pagamentos) : escolhido.valorMensalCentavos)} />
              </>
            )}
            {escolhido.retencaoImpostos ? <Info rotulo="Retenção de impostos" valor={`${rotuloRetencao(escolhido.retencaoTipo) || "—"} · ${formatarReais(escolhido.retencaoCentavos)}`} /> : null}
            <Info rotulo="Lançado por" valor={escolhido.autorNome || "sem nome"} />
          </dl>
          {pagamentos.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Este processo ainda não tem pagamentos lançados.</p>
          ) : (
            <div className="relatorio-tabela-wrap mt-4">
              {sequencia ? <p className="no-print mb-2 text-xs text-muted">Arraste para organizar.</p> : null}
              <table className="relatorio-tabela w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Nº</th>
                    <th className="py-2 pr-3 font-medium">Data</th>
                    {mostraFornecedor ? <th className="py-2 pr-3 font-medium">Fornecedor</th> : null}
                    {pagamentos.some((item) => "descontoCentavos" in item && item.descontoCentavos) ? (
                      <>
                        <th className="py-2 pr-3 font-medium">Valor bruto</th>
                        <th className="py-2 pr-3 font-medium">Retenção de {nomeRetencao}</th>
                        <th className="py-2 pr-3 font-medium">Valor líquido</th>
                      </>
                    ) : (
                      <th className="py-2 pr-3 font-medium">Valor</th>
                    )}
                    <th className="no-print py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {pagamentos.map((item, indice) => {
                    const numero = "numero" in item && item.numero ? item.numero : indice + 1;
                    const invalido = "invalido" in item && item.invalido;
                    const anterior = pagamentos[indice - 1];
                    const proximo = pagamentos[indice + 1];
                    return (
                    <tr key={item.id} data-pagamento={item.id} className={"border-b border-line " + (sobre === item.id ? "bg-pine-soft" : indice % 2 === 0 ? "bg-pine-soft/60" : "")}>
                      <td className="py-2 pr-3 font-medium text-ink">
                        {sequencia ? (
                          <button
                            type="button"
                            aria-label="Arrastar pagamento"
                            className="no-print mr-1 inline-grid size-8 cursor-grab place-items-center text-muted active:cursor-grabbing"
                            onPointerDown={(evento) => {
                              origem.current = item.id;
                              evento.currentTarget.setPointerCapture(evento.pointerId);
                            }}
                            onPointerMove={(evento) => {
                              if (!origem.current) return;
                              const alvo = document.elementFromPoint(evento.clientX, evento.clientY)?.closest("[data-pagamento]");
                              setSobre(alvo?.getAttribute("data-pagamento") ?? null);
                            }}
                            onPointerUp={(evento) => {
                              const alvo = document.elementFromPoint(evento.clientX, evento.clientY)?.closest("[data-pagamento]");
                              const destino = alvo?.getAttribute("data-pagamento") ?? item.id;
                              const idOrigem = origem.current;
                              origem.current = null;
                              setSobre(null);
                              if (idOrigem) onArrastar(escolhido.id, idOrigem, destino);
                            }}
                            onPointerCancel={() => {
                              origem.current = null;
                              setSobre(null);
                            }}
                          >
                            <GripVertical className="size-4" />
                          </button>
                        ) : null}
                        {invalido ? <Ban className="mr-1 inline size-4 text-seal" aria-label="Número inutilizado" /> : null}
                        {numero}
                      </td>
                      <td className="py-2 pr-3 text-ink">{invalido ? "Número inutilizado" : item.data ? formatDate(item.data) : "Sem data"}</td>
                      {mostraFornecedor ? <td className="py-2 pr-3 text-ink">{invalido ? "—" : "fornecedorNome" in item && item.fornecedorNome ? item.fornecedorNome : "—"}</td> : null}
                      {pagamentos.some((pagamento) => "descontoCentavos" in pagamento && pagamento.descontoCentavos) ? (
                        <>
                          <td className="py-2 pr-3 font-medium text-ink">{invalido ? "—" : formatarReais(item.valorCentavos)}</td>
                          <td className="py-2 pr-3 text-ink">{invalido ? "—" : formatarReais("descontoCentavos" in item ? item.descontoCentavos ?? 0 : 0)}</td>
                          <td className="py-2 pr-3 font-medium text-ink">{invalido ? "—" : formatarReais(item.valorCentavos - ("descontoCentavos" in item ? item.descontoCentavos ?? 0 : 0))}</td>
                        </>
                      ) : (
                        <td className="py-2 pr-3 font-medium text-ink">{invalido ? "—" : formatarReais(item.valorCentavos)}</td>
                      )}
                      <td className="no-print py-2 text-right">
                        {sequencia && !invalido ? (
                          <span className="inline-flex items-center justify-end">
                            <MenuInverter
                              podeCima={Boolean(anterior)}
                              podeBaixo={Boolean(proximo)}
                              onInverter={(lado) => onInverter(escolhido.id, item.id, lado)}
                            />
                            <MenuInvalidarNumero onInvalidar={() => onInvalidar(escolhido.id, item.id)} />
                          </span>
                        ) : null}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              {pagamentos.some((item) => "descontoCentavos" in item && item.descontoCentavos) ? (
                <>
                  <p className="mt-3 text-sm font-medium text-ink">Total bruto: {formatarReais(somaPagamentos(pagamentos))}</p>
                  <p className="mt-1 text-sm text-ink">Total da retenção de {nomeRetencao}: {formatarReais(pagamentos.reduce((soma, item) => soma + ("descontoCentavos" in item && !item.invalido ? item.descontoCentavos ?? 0 : 0), 0))}</p>
                  <p className="mt-1 text-sm font-medium text-ink">Total líquido: {formatarReais(somaPagamentos(pagamentos) - pagamentos.reduce((soma, item) => soma + ("descontoCentavos" in item && !item.invalido ? item.descontoCentavos ?? 0 : 0), 0))}</p>
                </>
              ) : (
                <p className="mt-3 text-sm font-medium text-ink">Total: {formatarReais(somaPagamentos(pagamentos))}</p>
              )}
              {escolhido && perfilContratacao(escolhido.status).contratado && !perfilContratacao(escolhido.status).fim && escolhido.valorTotalCentavos != null ? (
                <p className="mt-1 text-sm text-muted">Valor Homologado: {formatarReais(escolhido.valorTotalCentavos)}</p>
              ) : escolhido && !escolhido.pagamentoDemanda && escolhido.valorMensalCentavos != null && escolhido.valorTotalCentavos != null ? (
                <p className="mt-1 text-sm text-muted">Valor anual: {formatarReais(escolhido.valorTotalCentavos)}</p>
              ) : null}
            </div>
          )}
          <TimbradoRodape />
        </article>
      )}
    </div>
  );
}

function RelatorioPecas({
  ano,
  onAno,
  relatorio,
  onGerar,
}: {
  ano: string;
  onAno: (ano: string) => void;
  relatorio: { rotulo: string; itens: ProcessoAdmin[] } | null;
  onGerar: () => void;
}) {
  return (
    <>
      <div className="no-print rounded-2xl border border-line bg-sheet p-4">
        <h2 className="font-display text-2xl text-ink">Comunicações e pareceres</h2>
        <p className="mt-1 text-sm text-muted">
          Lista à parte, com o número de cada peça e a referência do processo administrativo.
        </p>
        <div className="mt-4 max-w-xs">
          <Campo label="Ano da peça">
            <select value={ano} onChange={(e) => onAno(e.target.value)} className={inputCls}>
              <option value="todos">Todos os anos</option>
              {anosDePeca().map((opcao) => (
                <option key={opcao} value={opcao}>
                  {opcao}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        <button
          type="button"
          onClick={onGerar}
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-pine px-4 text-sm font-medium text-sheet"
        >
          <FileText className="size-4" />
          Gerar relatório
        </button>
      </div>
      {relatorio && (
        <article className="relatorio-folha rounded-2xl border border-line bg-sheet p-4 md:p-6">
                <Timbrado />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-pine">Processos administrativos</p>
              <h2 className="font-display text-2xl text-ink sm:text-3xl">Comunicações internas e pareceres</h2>
              <p className="mt-1 text-sm text-muted">
                {relatorio.rotulo} · {relatorio.itens.length}{" "}
                {relatorio.itens.length === 1 ? "processo" : "processos"}
              </p>
            </div>
            <BotaoRelatorio />
          </div>
          {relatorio.itens.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Nenhuma comunicação interna ou parecer neste recorte.</p>
          ) : (
            <>
            <ul className="relatorio-cards mt-4 flex flex-col gap-3 md:hidden">
              {relatorio.itens.map((item) => (
                <li key={item.id} className="rounded-xl border border-line bg-paper p-3 text-sm">
                  <p className="font-medium text-ink">{rotuloNumero(item.numero, item.numeroAno)}</p>
                  <p className="mt-1 text-ink">{item.referencia || "Sem referência"}</p>
                  <p className="mt-2 text-muted">Comunicação interna</p>
                  <p className="text-ink">{formatarPeca(item.ciNumero, item.ciAno)}</p>
                  <p className="mt-2 text-muted">Origem</p>
                  <p className="break-words text-ink">{item.ciOrigem || "—"}</p>
                  <p className="mt-2 text-muted">Parecer</p>
                  <p className="text-ink">{item.parecerNa ? "N/A" : formatarPeca(item.parecerNumero, item.parecerAno)}</p>
                </li>
              ))}
            </ul>
            <div className="relatorio-tabela-wrap mt-4 hidden md:block">
              <table className="relatorio-tabela w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Processo</th>
                    <th className="py-2 pr-3 font-medium">Referência</th>
                    <th className="py-2 pr-3 font-medium">Comunicação interna</th>
                    <th className="py-2 pr-3 font-medium">Origem</th>
                    <th className="py-2 font-medium">Parecer</th>
                  </tr>
                </thead>
                <tbody>
                  {relatorio.itens.map((item) => (
                    <tr key={item.id} className="border-b border-line align-top">
                      <td className="py-2 pr-3 font-medium text-ink">{rotuloNumero(item.numero, item.numeroAno)}</td>
                      <td className="py-2 pr-3 text-ink">{item.referencia || "—"}</td>
                      <td className="py-2 pr-3 text-ink">{formatarPeca(item.ciNumero, item.ciAno)}</td>
                      <td className="py-2 pr-3 text-ink">{item.ciOrigem || "—"}</td>
                      <td className="py-2 text-ink">{item.parecerNa ? "N/A" : formatarPeca(item.parecerNumero, item.parecerAno)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          <TimbradoRodape />
        </article>
      )}
    </>
  );
}

function compararNumeroProcesso(a: ProcessoAdmin, b: ProcessoAdmin) {
  const ano = (a.numeroAno ?? 0) - (b.numeroAno ?? 0);
  if (ano !== 0) return ano;
  return a.numero.localeCompare(b.numero, "pt-BR", { numeric: true });
}

const LINKS_LANCAMENTO = [
  { id: "publicacao", falta: "Publicação", rotulo: "Link de publicação" },
  { id: "homologacao", falta: "Homologação", rotulo: "Link de homologação" },
  { id: "pncp", falta: "PNCP", rotulo: "Link do PNCP" },
  { id: "cancelamento", falta: "Cancelamento", rotulo: "Link de cancelamento" },
] as const;

type LinkLancamento = (typeof LINKS_LANCAMENTO)[number]["id"];

function aplicarLink(processo: ProcessoAdmin, id: LinkLancamento, url: string, na: boolean, autorNome: string): ProcessoAdmin {
  const atualizado: ProcessoAdmin = { ...processo };
  const opcao = LINKS_LANCAMENTO.find((item) => item.id === id);
  if (id === "publicacao") {
    atualizado.linkAbertura = na ? "" : url;
    atualizado.linkAberturaNa = na;
  } else if (id === "homologacao") {
    atualizado.linkHomologacao = na ? "" : url;
    atualizado.linkHomologacaoNa = na;
  } else if (id === "pncp") {
    atualizado.linkPncp = na ? "" : url;
    atualizado.linkPncpNa = na;
  } else {
    atualizado.linkCancelamento = na ? "" : url;
    atualizado.linkCancelamentoNa = na;
  }
  const texto = na ? `Marcou ${opcao?.falta.toLowerCase() ?? "o link"} como N/A.` : `Adicionou o link de ${opcao?.falta.toLowerCase() ?? "processo"}.`;
  atualizado.historico = [...processo.historico, evento(texto, autorNome, na ? undefined : url)];
  return atualizado;
}

function LinksFaltando({
  processos,
  autorNome,
  onSalvar,
}: {
  processos: ProcessoAdmin[];
  autorNome: string;
  onSalvar: (processo: ProcessoAdmin) => void;
}) {
  const [alvo, setAlvo] = useState<ProcessoAdmin | null>(null);
  const [escolhido, setEscolhido] = useState<LinkLancamento | null>(null);
  const [url, setUrl] = useState("");
  const [erroLink, setErroLink] = useState("");
  const linhas = processos
    .map((processo) => ({ processo, falta: linksEmFalta(processo) }))
    .filter((item) => item.falta.length > 0)
    .sort((a, b) => compararNumeroProcesso(a.processo, b.processo));
  const opcoes = alvo ? LINKS_LANCAMENTO.filter((item) => linksEmFalta(alvo).includes(item.falta)) : [];
  const opcao = opcoes.find((item) => item.id === escolhido) ?? null;

  function fechar() {
    setAlvo(null);
    setEscolhido(null);
    setUrl("");
    setErroLink("");
  }

  function gravar(atualizado: ProcessoAdmin) {
    onSalvar(atualizado);
    if (linksEmFalta(atualizado).length === 0) fechar();
    else {
      setAlvo(atualizado);
      setEscolhido(null);
      setUrl("");
      setErroLink("");
    }
  }

  return (
    <div>
      <h2 className="font-display text-2xl text-ink">Links</h2>
      <p className="mt-1 text-sm text-muted">
        Processos com link em branco, do menor número para o maior. Quando todos os links estão lançados, o processo sai da lista. Pronto pagamento, doações e outros não entram.
      </p>
      {linhas.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nenhum link faltando.</p>
      ) : (
        <div className="mt-4">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="py-2 pr-3 font-medium">Processo</th>
                <th className="py-2 pr-3 font-medium">Tipo</th>
                <th className="py-2 pr-3 font-medium">Número do tipo</th>
                <th className="py-2 pr-3 font-medium">Referência</th>
                <th className="py-2 pr-3 font-medium">Faltando</th>
                <th className="w-12 py-2 font-medium"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((item, indice) => (
                <tr key={item.processo.id} className={"border-b border-line " + (indice % 2 === 0 ? "bg-pine/5" : "")}>
                  <td className="py-2 pr-3 font-medium text-ink">{rotuloNumero(item.processo.numero, item.processo.numeroAno)}</td>
                  <td className="py-2 pr-3 text-ink">{item.processo.tipo}</td>
                  <td className="py-2 pr-3 text-ink">
                    {item.processo.tipoNumero != null ? `${String(item.processo.tipoNumero).padStart(2, "0")}/${item.processo.tipoAno ?? ""}` : "—"}
                  </td>
                  <td className="py-2 pr-3 text-ink">{item.processo.referencia || "—"}</td>
                  <td className="py-2 pr-3 text-ink">{item.falta.join(", ")}</td>
                  <td className="py-2 text-right">
                    <MenuLancamento
                      processo={item.processo}
                      onLancar={() => {
                        setAlvo(item.processo);
                        setEscolhido(null);
                        setUrl("");
                        setErroLink("");
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog.Root open={alvo !== null} onOpenChange={(aberto) => !aberto && fechar()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/50" />
          <Dialog.Content className="fixed inset-x-3 top-1/2 z-30 max-h-[90vh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-sm md:-translate-x-1/2">
            <Dialog.Title className="font-display text-2xl text-ink">Qual link?</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted">
              {alvo ? `${rotuloNumero(alvo.numero, alvo.numeroAno)} · ${alvo.tipo}` : "Escolha o link."}
            </Dialog.Description>
            {!opcao ? (
              <div className="mt-4 flex flex-col gap-2">
                {opcoes.map((item) => (
                  <div key={item.id} className="flex h-11 items-center rounded-xl border border-line">
                    <button
                      type="button"
                      onClick={() => {
                        setEscolhido(item.id);
                        setUrl("");
                        setErroLink("");
                      }}
                      className="min-w-0 flex-1 px-3 text-left text-sm font-medium text-ink"
                    >
                      {item.rotulo}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!alvo) return;
                        gravar(aplicarLink(alvo, item.id, "", true, autorNome));
                      }}
                      className="mr-1 inline-flex h-8 items-center rounded-lg bg-paper px-2.5 text-xs font-medium text-ink"
                    >
                      N/A
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <form
                className="mt-4 flex flex-col gap-3"
                onSubmit={(eventoForm) => {
                  eventoForm.preventDefault();
                  if (!alvo) return;
                  const endereco = normalizarLink(url) || "";
                  if (!endereco) {
                    setErroLink(url.trim() ? "O link está inválido." : "Informe o link.");
                    return;
                  }
                  gravar(aplicarLink(alvo, opcao.id, endereco, false, autorNome));
                }}
              >
                <input
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(evento) => setUrl(evento.target.value)}
                  className={inputCls}
                  placeholder="https://"
                  autoComplete="off"
                  required
                />
                {erroLink ? <p className="text-sm text-seal">{erroLink}</p> : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEscolhido(null);
                      setUrl("");
                      setErroLink("");
                    }}
                    className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-line text-sm font-medium text-ink"
                  >
                    Voltar
                  </button>
                  <button type="submit" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-pine text-sm font-medium text-sheet">
                    Salvar
                  </button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function MenuLancamento({ processo, onLancar }: { processo: ProcessoAdmin; onLancar: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((valor) => !valor)}
        className="grid size-9 place-items-center rounded-lg text-muted"
        aria-label={`Ações do processo ${rotuloNumero(processo.numero, processo.numeroAno)}`}
        aria-expanded={aberto}
      >
        <MoreVertical className="size-4" />
      </button>
      {aberto && (
        <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-sheet p-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              setAberto(false);
              onLancar();
            }}
            className="flex h-9 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-ink hover:bg-paper"
          >
            Lançamento
          </button>
        </div>
      )}
    </div>
  );
}

function CamposLinks({ form, onChange }: { form: FormAdmin; onChange: (form: FormAdmin) => void }) {
  const obrigatorio = exigeLinks(form.tipo);
  const podeNa = permitePublicacaoNa(form.tipo);
  const na = podeNa && form.linkAberturaNa;
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">Link de publicação</span>
          {podeNa && (
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.linkAberturaNa}
                onChange={(evento) => onChange({ ...form, linkAberturaNa: evento.target.checked, linkAbertura: evento.target.checked ? "" : form.linkAbertura })}
              />
              N/A
            </label>
          )}
        </div>
        {na ? (
          <p className="text-xs text-muted">Fica como N/A.</p>
        ) : (
          <input
            type="url"
            inputMode="url"
            value={form.linkAbertura}
            onChange={(e) => onChange({ ...form, linkAbertura: e.target.value, linkAberturaNa: false })}
            className={inputCls}
            placeholder="https://"
            required={obrigatorio}
          />
        )}
      </div>
      <Campo label="Houve retificação?">
        <select
          value={form.houveRetificacao ? "sim" : "nao"}
          onChange={(e) => {
            const sim = e.target.value === "sim";
            onChange({ ...form, houveRetificacao: sim, linkRetificacao: sim ? form.linkRetificacao : "" });
          }}
          className={inputCls}
        >
          <option value="nao">Não</option>
          <option value="sim">Sim</option>
        </select>
      </Campo>
      {form.houveRetificacao && (
        <Campo label="Link da retificação">
          <input
            type="url"
            inputMode="url"
            value={form.linkRetificacao}
            onChange={(e) => onChange({ ...form, linkRetificacao: e.target.value })}
            className={inputCls}
            placeholder="https://"
            required
          />
        </Campo>
      )}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink">Link de homologação</span>
          {ehHomologado(form.status) && (
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.linkHomologacaoNa}
                onChange={(evento) => onChange({ ...form, linkHomologacaoNa: evento.target.checked, linkHomologacao: evento.target.checked ? "" : form.linkHomologacao })}
              />
              N/A
            </label>
          )}
        </div>
        {ehHomologado(form.status) && form.linkHomologacaoNa ? (
          <p className="text-xs text-muted">Fica como N/A.</p>
        ) : (
          <input
            type="url"
            inputMode="url"
            value={form.linkHomologacao}
            onChange={(e) => onChange({ ...form, linkHomologacao: e.target.value, linkHomologacaoNa: false })}
            className={inputCls}
            placeholder="https://"
            required={ehHomologado(form.status)}
          />
        )}
      </div>
      <Campo label="Link do PNCP">
        <input
          type="url"
          inputMode="url"
          value={form.linkPncp}
          onChange={(e) => onChange({ ...form, linkPncp: e.target.value, linkPncpNa: false })}
          className={inputCls}
          placeholder="https://"
        />
      </Campo>
      {form.status === "cancelado" && (
        <Campo label="Link de cancelamento">
          <input
            type="url"
            inputMode="url"
            value={form.linkCancelamento}
            onChange={(e) => onChange({ ...form, linkCancelamento: e.target.value, linkCancelamentoNa: false })}
            className={inputCls}
            placeholder="https://"
            required
          />
        </Campo>
      )}
    </>
  );
}

function BotaoLink({ href, texto, children }: { href: string; texto: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink"
    >
      {children}
      {texto}
    </a>
  );
}

function BandeiraBrasil() {
  return (
    <svg viewBox="0 0 20 14" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden>
      <rect width="20" height="14" fill="#009b3a" />
      <polygon points="10,1.2 18.6,7 10,12.8 1.4,7" fill="#fedf00" />
      <circle cx="10" cy="7" r="2.7" fill="#002776" />
    </svg>
  );
}

function PagamentoPorDemanda({ form, onChange }: { form: FormAdmin; onChange: (form: FormAdmin) => void }) {
  return (
    <label className="flex items-start gap-2 rounded-2xl border border-line bg-paper p-3 text-sm font-medium text-ink">
      <input
        type="checkbox"
        className="mt-0.5"
        checked={form.pagamentoDemanda}
        onChange={(e) => onChange({ ...form, pagamentoDemanda: e.target.checked })}
      />
      <span>
        Pagamento por demanda
        <span className="mt-1 block font-normal text-muted">Marcada, o valor mensal passa a ser a soma dos pagamentos lançados no andamento. O valor anual da contratação permanece.</span>
      </span>
    </label>
  );
}

function SegundoContratado({
  nome,
  documento,
  nascimento,
  onChange,
}: {
  nome: string;
  documento: string;
  nascimento: string;
  onChange: (nome: string, documento: string, nascimento: string) => void;
}) {
  const cpf = documento.replace(/\D/g, "").length === 11;
  return (
    <>
      <Campo label="Segundo contratado ou fornecedor">
        <input
          value={nome}
          onChange={(e) => onChange(e.target.value, documento, nascimento)}
          className={inputCls}
          placeholder="Opcional"
          autoComplete="off"
        />
      </Campo>
      <Campo label="CPF ou CNPJ do segundo">
        <DocumentoComConsulta
          value={documento}
          nascimento={nascimento}
          onChange={(valor) => onChange(nome, valor, valor.replace(/\D/g, "").length === 11 ? nascimento : "")}
          placeholder="Opcional"
        />
      </Campo>
      {cpf && (
        <Campo label="Data de nascimento do segundo">
          <input type="date" value={nascimento} onChange={(e) => onChange(nome, documento, e.target.value)} className={inputCls} required autoComplete="off" />
        </Campo>
      )}
    </>
  );
}

function mensalNoRelatorio(item: ProcessoAdmin, inicio: string, fim: string): number | null {
  if (item.pagamentoDemanda && item.pagamentos.length > 0) {
    const noPeriodo = item.pagamentos.filter((pagamento) => !pagamento.invalido && pagamento.data >= inicio && pagamento.data <= fim);
    if (noPeriodo.length > 0) return somaPagamentos(noPeriodo);
    return somaPagamentos(item.pagamentos);
  }
  return item.valorMensalCentavos;
}

function semDiaPrazo(p: ProcessoAdmin): boolean {
  if (tipoSimples(p.tipo)) return true;
  const perfil = perfilContratacao(p.status);
  if (perfil.fim) return !p.vigenciaFim;
  if (perfil.contratado) return true;
  return !p.previsaoEtapa;
}

function faixaPrazo(status: string): number {
  if (status === "cancelado") return 3;
  if (encerraStatus("administrativo", status)) return 2;
  if (perfilContratacao(status).contratado) return 1;
  return 0;
}

function CartaoProcesso({ item, mensal }: { item: ProcessoAdmin; mensal?: number | null }) {
  const marco = marcoAdmin(item);
  return (
    <li className="rounded-xl border border-line bg-paper p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium text-ink">{rotuloNumero(item.numero, item.numeroAno)}</p>
        <p className="shrink-0 text-right text-ink">
          {item.valorTotalCentavos != null ? formatarReais(item.valorTotalCentavos) : item.valorEstimadoCentavos != null ? `${formatarReais(item.valorEstimadoCentavos)} estimado` : "—"}
        </p>
      </div>
      <p className="mt-1 break-words text-pine">{rotuloTipo(item.tipo, item.tipoNumero, item.tipoAno)}</p>
      <p className="mt-1 break-words text-ink">{item.referencia || "Sem referência"}</p>
      <p className="mt-1 text-muted">
        {statusAdminLabel(item.status)}
        {marco.data ? ` · ${formatDate(marco.data)}` : ""}
      </p>
      <p className="mt-1 break-words text-ink">
        {item.possuiContrato ? item.contratado || "Contrato" : item.contratado || "Sem contrato"}
        {item.contratado2 ? ` · ${item.contratado2}` : ""}
        {mensal != null ? ` · ${formatarReais(mensal)} / mês` : ""}
      </p>
    </li>
  );
}

function PecaCampos({
  titulo,
  numero,
  ano,
  onNumero,
  onAno,
  rotulo,
  obrigatorio = true,
  na = false,
  onNa,
}: {
  titulo: string;
  numero: string;
  ano: number;
  onNumero: (valor: string) => void;
  onAno: (ano: number) => void;
  rotulo?: (numero: number, ano: number) => string;
  obrigatorio?: boolean;
  na?: boolean;
  onNa?: (valor: boolean) => void;
}) {
  const pronto = numeroPeca(numero);
  const previa = na ? "N/A" : pronto == null ? "número/ano" : rotulo ? rotulo(pronto, ano) : `${pronto}/${ano}`;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink">{titulo}</p>
        {onNa && (
          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            <input type="checkbox" checked={na} onChange={(evento) => onNa(evento.target.checked)} />
            N/A
          </label>
        )}
      </div>
      {!na && (
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <Campo label="Número">
            <input
              value={numero}
              onChange={(e) => onNumero(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={inputCls}
              inputMode="numeric"
              placeholder="Ex.: 12"
              required={obrigatorio}
            />
          </Campo>
          <Campo label="Ano">
            <select value={ano} onChange={(e) => onAno(Number(e.target.value))} className={inputCls}>
              {anosDePeca().map((opcao) => (
                <option key={opcao} value={opcao}>
                  {opcao}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      )}
      <p className="text-xs text-muted">Fica como {previa}.</p>
    </div>
  );
}

function CertidoesLei({ consulta }: { consulta: ConsultaDocumento }) {
  const cnpj = consulta.tipo === "cnpj";
  const uf = cnpj ? consulta.uf.toUpperCase() : "";
  const inscricao = cnpj ? consulta.situacao || "Consultada" : "Número válido";
  const fazenda = uf ? FAZENDA_ESTADUAL[uf] : "";
  const itens: { nome: string; fundamento: string; situacao: string; url?: string }[] = [
    {
      nome: cnpj ? "Inscrição no CNPJ" : "Inscrição no CPF",
      fundamento: "Art. 68, I",
      situacao: inscricao,
      url: cnpj ? "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp" : undefined,
    },
    {
      nome: "Certidão conjunta da Fazenda Nacional",
      fundamento: "Art. 68, III · Receita Federal e PGFN",
      situacao: "Emitida no órgão",
      url: cnpj ? "https://servicos.receitafederal.gov.br/servico/certidoes/#/home/cnpj" : "https://servicos.receitafederal.gov.br/servico/certidoes/#/home/cpf",
    },
    {
      nome: "Certificado de regularidade do FGTS",
      fundamento: "Art. 68, IV · Caixa",
      situacao: cnpj ? "Emitido no órgão" : "Não se aplica à pessoa física, salvo se for empregadora",
      url: cnpj ? "https://consulta-crf.caixa.gov.br/consultacrf/pages/consultaEmpregador.jsf" : undefined,
    },
    {
      nome: "Certidão de débitos trabalhistas",
      fundamento: "Art. 68, V · Justiça do Trabalho",
      situacao: "Emitida no órgão",
      url: "https://cndt-certidao.tst.jus.br/gerarCertidao",
    },
    {
      nome: uf ? `Regularidade estadual · ${uf}` : "Regularidade estadual da sede",
      fundamento: "Art. 68, VI",
      situacao: cnpj ? (uf ? "Emitida na fazenda do estado" : "A sede não veio na consulta") : "Depende do domicílio do titular",
      url: fazenda || undefined,
    },
    {
      nome: cnpj && consulta.municipio ? `Regularidade municipal · ${consulta.municipio}` : "Regularidade municipal da sede",
      fundamento: "Art. 68, VI",
      situacao: "Emitida pela prefeitura da sede",
    },
  ];
  if (uf === "" || uf === "MG") {
    itens.push({
      nome: "Falência e concordata · Minas Gerais",
      fundamento: "Art. 69, II · TJMG",
      situacao: "No tribunal, escolha a certidão de falência e concordata",
      url: "https://rupe.tjmg.jus.br/rupe/justica/publico/certidoes/criarSolicitacaoCertidao.rupe?solicitacaoPublica=true",
    });
  }
  return (
    <section className="mt-6">
      <h3 className="font-display text-xl text-ink">Certidões da Lei 14.133/2021</h3>
      <p className="mt-1 text-sm text-muted">Art. 68. A situação da inscrição aparece na consulta. O botão abre o comprovante oficial para salvar em PDF. As outras certidões são emitidas no órgão.</p>
      <ul className="mt-3 overflow-hidden rounded-2xl border border-line">
        {itens.map((item, indice) => (
          <li key={item.nome} className={"flex flex-col gap-2 border-b border-line px-3 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between " + (indice % 2 === 0 ? "bg-pine/5" : "bg-sheet")}>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{item.nome}</p>
              <p className="text-xs text-muted">{item.fundamento}</p>
              <p className="text-sm text-ink">{item.situacao}</p>
            </div>
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-pine px-3 text-sm font-medium text-sheet">
                <FileText className="size-4" />
                Emitir e baixar
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const FAZENDA_ESTADUAL: Record<string, string> = {
  AC: "https://sefaz.ac.gov.br",
  AL: "https://www.sefaz.al.gov.br",
  AM: "https://online.sefaz.am.gov.br",
  AP: "https://www.sefaz.ap.gov.br",
  BA: "https://www.sefaz.ba.gov.br",
  CE: "https://www.sefaz.ce.gov.br",
  DF: "https://www.receita.fazenda.df.gov.br",
  ES: "https://sefaz.es.gov.br",
  GO: "https://www.sefaz.go.gov.br",
  MA: "https://sistemas.sefaz.ma.gov.br",
  MG: "https://www2.fazenda.mg.gov.br/sol/ctrl/SOL/CDT/SERVICO_829?ACAO=INICIAR",
  MS: "https://www.sefaz.ms.gov.br",
  MT: "https://www.sefaz.mt.gov.br",
  PA: "https://www.sefa.pa.gov.br",
  PB: "https://www.sefaz.pb.gov.br",
  PE: "https://www.sefaz.pe.gov.br",
  PI: "https://www.sefaz.pi.gov.br",
  PR: "https://www.fazenda.pr.gov.br",
  RJ: "https://www4.fazenda.rj.gov.br/certidao-fiscal-web/emitirCertidao.jsf",
  RN: "https://www.set.rn.gov.br",
  RO: "https://www.sefin.ro.gov.br",
  RR: "https://www.sefaz.rr.gov.br",
  RS: "https://www.sefaz.rs.gov.br/SAT/CertidaoSitFiscalSolic.aspx",
  SC: "https://sat.sef.sc.gov.br/tax.NET/Sat.CtaCte.Web/CertidaoNegativa.aspx",
  SE: "https://www.sefaz.se.gov.br",
  SP: "https://www10.fazenda.sp.gov.br/CertidaoNegativaDeb/Pages/EmissaoCertidaoNegativa.aspx",
  TO: "https://www.sefaz.to.gov.br",
};

function PainelConsulta({
  numeroInicial,
  nascimentoInicial,
  embutido,
  mostrarNascimento,
}: {
  numeroInicial?: string;
  nascimentoInicial?: string;
  embutido?: boolean;
  mostrarNascimento?: boolean;
}) {
  const [numero, setNumero] = useState(numeroInicial ?? "");
  const [nascimento, setNascimento] = useState(nascimentoInicial ?? "");
  const [nome, setNome] = useState("");
  const [encontrados, setEncontrados] = useState<ResultadoNomeCnpj[]>([]);
  const [consulta, setConsulta] = useState<ConsultaDocumento | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [buscandoNome, setBuscandoNome] = useState(false);

  const consultar = useCallback(async (valor: string, dataNascimento: string) => {
    const digitos = valor.replace(/\D/g, "");
    if (digitos.length !== 11 && digitos.length !== 14) {
      setErro("Informe o CPF ou o CNPJ completo.");
      setConsulta(null);
      return;
    }
    if (digitos.length === 11 && !dataNascimento) {
      setErro("Informe a data de nascimento.");
      setConsulta(null);
      return;
    }
    setOcupado(true);
    setErro("");
    try {
      setConsulta(await consultarDocumento({ data: { documento: digitos, nascimento: dataNascimento } }));
    } catch (err) {
      setConsulta(null);
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  }, []);

  const buscarNome = useCallback(async (valor: string) => {
    const termo = valor.trim();
    if (termo.length < 3) {
      setErro("Informe pelo menos 3 letras do nome.");
      setEncontrados([]);
      return;
    }
    setBuscandoNome(true);
    setErro("");
    setConsulta(null);
    try {
      const lista = await buscarCnpjPorNome({ data: { nome: termo } });
      setEncontrados(lista);
      if (lista.length === 0) setErro("Nenhuma empresa encontrada com esse começo de nome.");
    } catch (err) {
      setEncontrados([]);
      setErro(mensagemErro(err));
    } finally {
      setBuscandoNome(false);
    }
  }, []);

  useEffect(() => {
    const digitos = (numeroInicial ?? "").replace(/\D/g, "");
    if (digitos.length === 14 || (digitos.length === 11 && nascimentoInicial)) void consultar(numeroInicial ?? "", nascimentoInicial ?? "");
  }, [numeroInicial, nascimentoInicial, consultar]);

  const cpf = numero.replace(/\D/g, "").length === 11;

  return (
    <div>
      {!embutido && (
        <>
          <h2 className="font-display text-2xl text-ink">Consulta CPF/CNPJ</h2>
          <p className="mt-1 text-sm text-muted">Consulta o CNPJ e, no CPF, usa a data de nascimento sem gravá-la no detalhe do processo. O nome busca pelo começo da razão social ou do nome fantasia.</p>
        </>
      )}
      {!embutido && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            autoComplete="off"
            placeholder="Nome ou razão social"
            className={inputCls + " sm:max-w-md"}
            onKeyDown={(evento) => {
              if (evento.key !== "Enter") return;
              evento.preventDefault();
              void buscarNome(nome);
            }}
          />
          <button
            type="button"
            disabled={buscandoNome}
            onClick={() => void buscarNome(nome)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-sheet px-4 text-sm font-medium text-ink disabled:opacity-60"
          >
            <Search className="size-4" />
            {buscandoNome ? "Buscando…" : "Buscar por nome"}
          </button>
        </div>
      )}
      {encontrados.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {encontrados.map((item) => (
            <li key={item.cnpj}>
              <button
                type="button"
                onClick={() => {
                  setNumero(item.cnpj);
                  setEncontrados([]);
                  void consultar(item.cnpj, "");
                }}
                className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-left text-sm hover:border-pine"
              >
                <span className="block font-medium text-ink">{item.razaoSocial}</span>
                <span className="block text-muted">
                  {item.cnpj}
                  {item.nomeFantasia ? ` · ${item.nomeFantasia}` : ""}
                  {item.municipio ? ` · ${item.municipio}${item.uf ? `/${item.uf}` : ""}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={(embutido ? "" : "mt-4 ") + "flex flex-col gap-2 sm:flex-row"}>
        <input
          value={numero}
          onChange={(evento) => setNumero(mascaraDocumento(evento.target.value))}
          inputMode="numeric"
          autoComplete="off"
          placeholder="CPF ou CNPJ"
          className={inputCls + (embutido ? "" : " sm:max-w-xs")}
          onKeyDown={(evento) => {
            if (evento.key !== "Enter") return;
            evento.preventDefault();
            evento.stopPropagation();
            void consultar(numero, nascimento);
          }}
        />
        {mostrarNascimento && cpf && (
          <input type="date" value={nascimento} onChange={(evento) => setNascimento(evento.target.value)} className={inputCls + " sm:max-w-xs"} autoComplete="off" />
        )}
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void consultar(numero, nascimento)}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-pine px-4 text-sm font-medium text-sheet disabled:opacity-60"
        >
          <Search className="size-4" />
          {ocupado ? "Consultando…" : "Consultar"}
        </button>
      </div>
      {erro ? <p className="mt-3 text-sm text-seal">{erro}</p> : null}
      {consulta ? <ResultadoConsulta consulta={consulta} /> : null}
      {!embutido && consulta ? <CertidoesLei consulta={consulta} /> : null}
    </div>
  );
}

function ResultadoConsulta({ consulta }: { consulta: ConsultaDocumento }) {
  if (consulta.tipo === "cpf") {
    return (
      <div className="mt-4 rounded-2xl border border-line bg-paper p-4">
        <p className="text-xs text-muted">{consulta.cpf}</p>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-xs text-muted">Número</dt>
            <dd className="text-sm text-ink">Válido</dd>
          </div>
          {consulta.regiao ? (
            <div>
              <dt className="text-xs text-muted">Região fiscal do número</dt>
              <dd className="text-sm text-ink">{consulta.regiao}</dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-3 text-justify text-sm text-muted">{consulta.aviso}</p>
        <a
          href="https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/ConsultaPublica.asp"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex h-10 items-center rounded-xl bg-pine px-3 text-sm font-medium text-sheet"
        >
          Abrir comprovante na Receita
        </a>
      </div>
    );
  }
  const campos = [
    ["Razão social", consulta.razaoSocial],
    ["Nome fantasia", consulta.nomeFantasia],
    ["Situação", consulta.situacao],
    ["Abertura", consulta.abertura],
    ["Natureza jurídica", consulta.natureza],
    ["Porte", consulta.porte],
    ["Capital social", consulta.capital],
    ["CNAE", consulta.cnae],
    ["Endereço", consulta.endereco],
    ["CEP", consulta.cep],
    ["Telefone", consulta.telefone],
    ["E-mail", consulta.email],
  ].filter(([, valor]) => valor);
  return (
    <div className="mt-4 rounded-2xl border border-line bg-paper p-4">
      <p className="text-xs text-muted">{consulta.cnpj}</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {campos.map(([rotulo, valor]) => (
          <div key={rotulo} className={rotulo === "Endereço" || rotulo === "Razão social" || rotulo === "CNAE" ? "sm:col-span-2" : undefined}>
            <dt className="text-xs text-muted">{rotulo}</dt>
            <dd className="text-sm text-ink">{valor}</dd>
          </div>
        ))}
      </dl>
      {consulta.socios.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium text-ink">Quadro societário</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {consulta.socios.map((socio) => (
              <li key={socio.nome + socio.qualificacao} className="text-sm text-ink">
                {socio.nome}
                {socio.qualificacao ? <span className="text-muted"> · {socio.qualificacao}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function DocumentoComConsulta({
  value,
  nascimento,
  onChange,
  placeholder,
  required,
}: {
  value: string;
  nascimento?: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <div className="relative">
        <input
          value={value}
          onChange={(evento) => onChange(mascaraDocumento(evento.target.value))}
          className={inputCls + " pr-12"}
          inputMode="numeric"
          placeholder={placeholder}
          required={required}
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-pine text-sheet"
          aria-label="Consultar CPF ou CNPJ"
        >
          <Search className="size-4" />
        </button>
      </div>
      <Dialog.Root open={aberto} onOpenChange={setAberto}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50" />
          <Dialog.Content
            className="fixed inset-x-3 top-1/2 z-50 max-h-[90vh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-sheet p-5 md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2"
            onClick={(evento) => evento.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <Dialog.Title className="font-display text-2xl text-ink">Consulta</Dialog.Title>
              <Dialog.Close type="button" className="grid size-9 place-items-center rounded-lg text-muted" aria-label="Fechar">
                <X className="size-4" />
              </Dialog.Close>
            </div>
            {aberto ? <PainelConsulta numeroInicial={value} nascimentoInicial={nascimento} embutido /> : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function pontoFinal(texto: string) {
  const limpo = texto.trim();
  if (!limpo) return "";
  return /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
}

function dataBr(iso: string) {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  if (!ano || !mes || !dia) return iso;
  return `${dia}/${mes}/${ano}`;
}

function escaparHtml(texto: string) {
  return texto.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
}

function fundamento(valor: string, rotulo: string) {
  return { valor, rotulo };
}

const FUNDAMENTOS_28 = [
  fundamento("inciso I do artigo 28 da lei 14.133 de 2021", "Art. 28, I — pregão"),
  fundamento("inciso II do artigo 28 da lei 14.133 de 2021", "Art. 28, II — concorrência"),
  fundamento("inciso III do artigo 28 da lei 14.133 de 2021", "Art. 28, III — concurso"),
  fundamento("inciso IV do artigo 28 da lei 14.133 de 2021", "Art. 28, IV — leilão"),
  fundamento("inciso V do artigo 28 da lei 14.133 de 2021", "Art. 28, V — diálogo competitivo"),
];

const FUNDAMENTOS_74 = [
  fundamento("inciso I do artigo 74 da lei 14.133 de 2021", "Art. 74, I — fornecedor exclusivo"),
  fundamento("inciso II do artigo 74 da lei 14.133 de 2021", "Art. 74, II — profissional do setor artístico"),
  fundamento("alínea a do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, a — estudos, planejamentos e projetos"),
  fundamento("alínea b do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, b — pareceres, perícias e avaliações"),
  fundamento("alínea c do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, c — assessorias, consultorias e auditorias"),
  fundamento("alínea d do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, d — fiscalização, supervisão ou gerenciamento"),
  fundamento("alínea e do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, e — patrocínio ou defesa de causas"),
  fundamento("alínea f do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, f — treinamento e aperfeiçoamento"),
  fundamento("alínea g do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, g — restauração de obras de arte"),
  fundamento("alínea h do inciso III do artigo 74 da lei 14.133 de 2021", "Art. 74, III, h — controles de qualidade e tecnológico"),
  fundamento("inciso IV do artigo 74 da lei 14.133 de 2021", "Art. 74, IV — credenciamento"),
  fundamento("inciso V do artigo 74 da lei 14.133 de 2021", "Art. 74, V — aquisição ou locação de imóvel"),
];

const FUNDAMENTOS_75 = [
  fundamento("inciso I do artigo 75 da lei 14.133 de 2021", "Art. 75, I — obras e serviços de engenharia"),
  fundamento("inciso II do artigo 75 da lei 14.133 de 2021", "Art. 75, II — outros serviços e compras"),
  fundamento("alínea a do inciso III do artigo 75 da lei 14.133 de 2021", "Art. 75, III, a — licitação deserta"),
  fundamento("alínea b do inciso III do artigo 75 da lei 14.133 de 2021", "Art. 75, III, b — preços superiores ao mercado"),
  fundamento("alínea a do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, a — manutenção na garantia"),
  fundamento("alínea b do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, b — acordo internacional"),
  fundamento("alínea c do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, c — pesquisa e desenvolvimento"),
  fundamento("alínea d do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, d — transferência de tecnologia"),
  fundamento("alínea e do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, e — gêneros perecíveis"),
  fundamento("alínea f do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, f — alta complexidade e defesa nacional"),
  fundamento("alínea g do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, g — materiais das Forças Armadas"),
  fundamento("alínea h do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, h — operações de paz"),
  fundamento("alínea i do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, i — estada eventual de efetivos"),
  fundamento("alínea j do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, j — cooperativas de catadores"),
  fundamento("alínea k do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, k — obras de arte e objetos históricos"),
  fundamento("alínea l do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, l — rastreamento e obtenção de provas"),
  fundamento("alínea m do inciso IV do artigo 75 da lei 14.133 de 2021", "Art. 75, IV, m — medicamentos para doenças raras"),
  fundamento("inciso V do artigo 75 da lei 14.133 de 2021", "Art. 75, V — Lei de Inovação"),
  fundamento("inciso VI do artigo 75 da lei 14.133 de 2021", "Art. 75, VI — segurança nacional"),
  fundamento("inciso VII do artigo 75 da lei 14.133 de 2021", "Art. 75, VII — guerra, defesa, sítio ou intervenção"),
  fundamento("inciso VIII do artigo 75 da lei 14.133 de 2021", "Art. 75, VIII — emergência ou calamidade pública"),
  fundamento("inciso IX do artigo 75 da lei 14.133 de 2021", "Art. 75, IX — órgão ou entidade criado para esse fim"),
  fundamento("inciso X do artigo 75 da lei 14.133 de 2021", "Art. 75, X — intervenção no domínio econômico"),
  fundamento("inciso XI do artigo 75 da lei 14.133 de 2021", "Art. 75, XI — contrato de programa"),
  fundamento("inciso XII do artigo 75 da lei 14.133 de 2021", "Art. 75, XII — produtos estratégicos do SUS"),
  fundamento("inciso XIII do artigo 75 da lei 14.133 de 2021", "Art. 75, XIII — comissão de avaliação de técnica"),
  fundamento("inciso XIV do artigo 75 da lei 14.133 de 2021", "Art. 75, XIV — associação de pessoas com deficiência"),
  fundamento("inciso XV do artigo 75 da lei 14.133 de 2021", "Art. 75, XV — instituição de ciência e tecnologia"),
  fundamento("inciso XVI do artigo 75 da lei 14.133 de 2021", "Art. 75, XVI — tecnologias sociais de acesso à água"),
];

const FUNDAMENTOS_76 = [
  fundamento("alínea b do inciso I do artigo 76 da lei 14.133 de 2021", "Art. 76, I, b — doação de bem imóvel"),
  fundamento("alínea a do inciso II do artigo 76 da lei 14.133 de 2021", "Art. 76, II, a — doação de bem móvel"),
];

const FUNDAMENTO_95 = [fundamento("§ 2º do artigo 95 da lei 14.133 de 2021", "Art. 95, § 2º — pronto pagamento")];

const FUNDAMENTOS_TODOS = [...FUNDAMENTOS_28, ...FUNDAMENTOS_74, ...FUNDAMENTOS_75, ...FUNDAMENTOS_76, ...FUNDAMENTO_95];

function fundamentosDoTipo(tipo: string) {
  if (tipo === "Pregão") return [FUNDAMENTOS_28[0]];
  if (tipo === "Concorrência") return [FUNDAMENTOS_28[1]];
  if (tipo === "Concurso") return [FUNDAMENTOS_28[2]];
  if (tipo === "Leilão") return [FUNDAMENTOS_28[3]];
  if (tipo === "Diálogo Competitivo") return [FUNDAMENTOS_28[4]];
  if (tipo === "Dispensa de Licitação") return FUNDAMENTOS_75;
  if (tipo === "Inexigibilidade de Licitação") return FUNDAMENTOS_74;
  if (tipo === "Pronto Pagamento") return FUNDAMENTO_95;
  if (tipo === "Doação") return FUNDAMENTOS_76;
  return FUNDAMENTOS_TODOS;
}

function fundamentoInicial(tipo: string) {
  const opcoes = fundamentosDoTipo(tipo);
  return opcoes.length === 1 ? opcoes[0].valor : "";
}

function rotuloLista(processo: ProcessoAdmin) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "Sem número";
  const referencia = processo.referencia.trim();
  return referencia ? `${numero} · ${referencia}` : `${numero} · ${processo.tipo}`;
}

function extratoPadraoContrato(processo: ProcessoAdmin) {
  const perfil = perfilContratacao(processo.status);
  if (perfil.contratado && !perfil.fim) return false;
  return processo.possuiContrato;
}

function textoExtrato(processo: ProcessoAdmin, fundamento: string, assinatura: string, contrato: boolean) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipo = processo.tipo.toLocaleLowerCase("pt-BR");
  const nome = processo.contratado.trim().toLocaleUpperCase("pt-BR");
  const digitos = processo.documento.replace(/\D/g, "");
  const docRotulo = digitos.length === 11 ? "CPF nº" : "CNPJ nº";
  const doc = mascaraDocumento(processo.documento) || processo.documento.trim();
  const objeto = pontoFinal(processo.objeto);
  const base = pontoFinal(fundamento);
  const valor = formatarReais(processo.valorTotalCentavos).replace(/\u00a0/g, " ");
  if (contrato) {
    return `<strong>EXTRATO DE CONTRATO:</strong> Processo nº: ${escaparHtml(numero)} <strong>Tipo do processo:</strong> ${escaparHtml(tipo)}. <strong>Contratado:</strong> ${escaparHtml(nome)}, ${docRotulo} ${escaparHtml(doc)}. <strong>Objeto:</strong> ${escaparHtml(objeto)} <strong>Fundamento Legal:</strong> ${escaparHtml(base)} <strong>Assinatura do contrato:</strong> ${escaparHtml(dataBr(assinatura))} <strong>Valor GLOBAL da contratação:</strong> ${escaparHtml(valor)}.`;
  }
  return `<strong>EXTRATO DE AQUISIÇÃO:</strong> Processo nº: ${escaparHtml(numero)} <strong>Tipo do processo:</strong> ${escaparHtml(tipo)}. <strong>Contratado:</strong> ${escaparHtml(nome)}, ${docRotulo} ${escaparHtml(doc)}. <strong>Objeto:</strong> ${escaparHtml(objeto)} <strong>Fundamento Legal:</strong> ${escaparHtml(base)} <strong>Valor da aquisição:</strong> ${escaparHtml(valor)}`;
}

function baixarExtratos(itens: { processo: ProcessoAdmin; fundamento: string; assinatura: string; contrato: boolean }[]) {
  if (!itens.length) return;
  const blocos = itens.map((item) => `<p>${textoExtrato(item.processo, item.fundamento, item.assinatura, item.contrato)}</p>`).join("<p>&nbsp;</p>");
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'><style>body{font-family:'Times New Roman',Times,serif;font-size:12pt;}p{text-align:justify;line-height:1.15;margin:0;}</style></head><body>${blocos}</body></html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const primeiro = itens[0].processo;
  const numero = primeiro.numero ? rotuloNumero(primeiro.numero, primeiro.numeroAno) : "processo";
  const nome =
    itens.length === 1
      ? `${itens[0].contrato ? "Extrato de contrato" : "Extrato de aquisição"} ${numero.replaceAll("/", "-")}.doc`
      : "Extratos.doc";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

async function baixarTermo(processo: ProcessoAdmin, timbre: TimbradoEquipe, assinante: string, funcao: string) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipo = processo.tipo.toLocaleUpperCase("pt-BR");
  const tipoFrase = processo.tipo.toLocaleLowerCase("pt-BR");
  const peca =
    processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null
      ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}`
      : "";
  const contratado = processo.contratado.trim().toLocaleUpperCase("pt-BR") || "____________________";
  const digitos = processo.documento.replace(/\D/g, "");
  const docRotulo = digitos.length === 11 ? "CPF" : "CNPJ";
  const doc = mascaraDocumento(processo.documento) || processo.documento.trim() || "____________________";
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const cidade = timbre.linha2.trim() || (timbre.arquivo ? await cidadeDoTimbrado(timbre.arquivo) : "") || timbre.linha1.trim();
  const dataCompleta = cidade ? `${cidade}, ${data}.` : `${data}.`;
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade ? `Presidente da Câmara Municipal de ${cidade}` : funcao;
  const numeroArquivo = `Termo de encerramento ${numero.replaceAll("/", "-")}`;
  const blocos: BlocoTermo[] = [
    { titulo: true, partes: [{ texto: `TERMO DE ENCERRAMENTO DE PROCESSO DE ${tipo}` }] },
    { junto: true, partes: [{ texto: `PROCESSO ADMINISTRATIVO Nº ${numero}`, negrito: true }] },
    { partes: [{ texto: peca ? `${tipo} ${peca}` : tipo, negrito: true }] },
    { recuo: true, partes: [{ texto: "Considerando", negrito: true }, { texto: " o disposto na Lei nº 14.133/2021, que estabelece normas gerais de licitação e contratação para a Administração Pública;" }] },
    { recuo: true, partes: [{ texto: "Considerando", negrito: true }, { texto: ` que o presente processo de ${tipoFrase}, identificado pelo nº ${numero}, foi conduzido conforme os requisitos legais e normativos aplicáveis, garantindo a regularidade da despesa pública;` }] },
    { recuo: true, partes: [{ texto: "Considerando", negrito: true }, { texto: " que o pagamento referente à despesa foi devidamente realizado em favor de " }, { texto: contratado, negrito: true }, { texto: `, inscrito no ${docRotulo} ` }, { texto: doc, negrito: true }, { texto: ", conforme comprovante de pagamento anexo anteriormente;" }] },
    { recuo: true, partes: [{ texto: "Considerando", negrito: true }, { texto: " que não há pendências documentais, financeiras ou administrativas relacionadas ao presente processo;" }] },
    { recuo: true, partes: [{ texto: "Resolve-se", negrito: true }, { texto: " pelo " }, { texto: "encerramento do processo de", negrito: true }, { texto: ` ${tipoFrase}, com o devido arquivamento dos documentos pertinentes, garantindo a transparência e conformidade com os princípios da administração pública.` }] },
    { recuo: true, partes: [{ texto: "Registra-se para os devidos fins." }] },
    { recuo: true, partes: [{ texto: dataCompleta }] },
    { centro: true, junto: true, antes: true, partes: [{ texto: assinante, negrito: true }] },
    { centro: true, junto: true, partes: [{ texto: funcaoFinal }] },
  ];
  if (timbre.arquivo) {
    const arquivo = await termoNoTimbrado(timbre.arquivo, blocos);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = `${numeroArquivo}.docx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    return;
  }
  const marca = timbre.imagem.startsWith("data:image/")
    ? `<p style="text-align:center;margin:0;"><img src="${timbre.imagem}" width="78" height="103" alt=""></p>`
    : "";
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'>
<style>
body, p { font-family: Arial, sans-serif; font-size: 12pt; color: #111; }
p { margin: 0 0 12pt; line-height: 1.15; text-align: justify; font-size: 12pt; }
.titulo { text-align: center; font-size: 12pt; font-weight: bold; margin: 0 0 26pt; }
.ident { text-align: left; font-size: 12pt; font-weight: bold; margin: 0; line-height: 1.15; }
.ident-fim { text-align: left; font-size: 12pt; font-weight: bold; margin: 0 0 12pt; line-height: 1.15; }
.recuo { text-indent: 1.25cm; }
.centro { text-align: center; text-indent: 0; margin: 0; }
.assinatura { text-align: center; text-indent: 0; margin: 42pt 0 0; }
.timbre { text-align: center; color: #1F3864; font-weight: bold; font-size: 14pt; line-height: 1.1; margin: 0; }
.rodape { text-align: center; color: #1F3864; font-size: 10pt; line-height: 1.3; margin: 0; }
.linha { border: 0; border-top: 1.5pt solid #1F3864; margin: 8pt 0 14pt; }
</style>
</head><body>
${marca}
${timbre.linha1.trim() ? `<p class="timbre">${escaparHtml(timbre.linha1.trim())}</p>` : ""}
${timbre.linha2.trim() ? `<p class="timbre">${escaparHtml(timbre.linha2.trim())}</p>` : ""}
<hr class="linha">
<p class="titulo"><b>TERMO DE ENCERRAMENTO DE PROCESSO DE ${escaparHtml(tipo)}</b></p>
<p class="ident"><b>PROCESSO ADMINISTRATIVO Nº ${escaparHtml(numero)}</b></p>
<p class="ident-fim"><b>${escaparHtml(peca ? `${tipo} ${peca}` : tipo)}</b></p>
<p class="recuo"><b>Considerando</b> o disposto na Lei nº 14.133/2021, que estabelece normas gerais de licitação e contratação para a Administração Pública;</p>
<p class="recuo"><b>Considerando</b> que o presente processo de ${escaparHtml(tipoFrase)}, identificado pelo nº ${escaparHtml(numero)}, foi conduzido conforme os requisitos legais e normativos aplicáveis, garantindo a regularidade da despesa pública;</p>
<p class="recuo"><b>Considerando</b> que o pagamento referente à despesa foi devidamente realizado em favor de <b>${escaparHtml(contratado)}</b>, inscrito no ${docRotulo} <b>${escaparHtml(doc)}</b>, conforme comprovante de pagamento anexo anteriormente;</p>
<p class="recuo"><b>Considerando</b> que não há pendências documentais, financeiras ou administrativas relacionadas ao presente processo;</p>
<p class="recuo"><b>Resolve-se</b> pelo <b>encerramento do processo de</b> ${escaparHtml(tipoFrase)}, com o devido arquivamento dos documentos pertinentes, garantindo a transparência e conformidade com os princípios da administração pública.</p>
<p class="recuo">Registra-se para os devidos fins.</p>
<p class="recuo">${escaparHtml(dataCompleta)}</p>
<p class="assinatura"><b>${escaparHtml(assinante)}</b></p>
<p class="centro">${escaparHtml(funcaoFinal)}</p>
<hr class="linha">
${timbre.rodape1.trim() ? `<p class="rodape"><b>${escaparHtml(timbre.rodape1.trim())}</b></p>` : ""}
${timbre.rodape2.trim() ? `<p class="rodape">${escaparHtml(timbre.rodape2.trim())}</p>` : ""}
</body></html>`;
  const arquivo = new Blob(["\ufeff", html], { type: "application/msword" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = `Termo de encerramento ${numero.replaceAll("/", "-")}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

async function baixarParecer(processo: ProcessoAdmin, timbre: TimbradoEquipe, fundamento: string, assinante: string, funcao: string) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipo = processo.tipo.toLocaleUpperCase("pt-BR");
  const peca =
    processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null
      ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}`
      : "";
  const objeto = processo.objeto.trim().replace(/[.;]\s*$/, "") || "da contratação descrita nos autos";
  const fornecedor = processo.contratado.trim()
    ? `pelo(s) fornecedor(es) ${processo.contratado.trim().toLocaleUpperCase("pt-BR")}`
    : "pelo(s) fornecedor(es)";
  const base = fundamento.trim();
  const baseTitulo = base ? base.charAt(0).toLocaleUpperCase("pt-BR") + base.slice(1) : "";
  const direta = processo.tipo === "Dispensa de Licitação" || processo.tipo === "Inexigibilidade de Licitação";
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const cidade = timbre.linha2.trim() || (timbre.arquivo ? await cidadeDoTimbrado(timbre.arquivo) : "") || timbre.linha1.trim();
  const dataCompleta = cidade ? `${cidade}, ${data}.` : `${data}.`;
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade ? `Presidente da Câmara Municipal de ${cidade}` : funcao;
  const bloco = (item: BlocoTermo): BlocoTermo => ({ ...item, tamanho: item.tamanho ?? 22 });
  const blocos: BlocoTermo[] = [
    bloco({ titulo: true, junto: true, partes: [{ texto: "SOLICITAÇÃO DE PARECERES TÉCNICOS" }] }),
    bloco({ titulo: true, junto: Boolean(baseTitulo), partes: [{ texto: `PROCEDIMENTO DE ${tipo}` }] }),
  ];
  if (baseTitulo) blocos.push(bloco({ centro: true, italico: true, tamanho: 18, partes: [{ texto: `(${baseTitulo})` }] }));
  blocos.push(
    bloco({ junto: true, partes: [{ texto: `Procedimento Administrativo nº: ${numero}`, negrito: true }] }),
    bloco({ partes: [{ texto: peca ? `${processo.tipo}: ${peca}` : processo.tipo, negrito: true }] }),
    bloco({ recuo: true, partes: [{ texto: `Considerando a necessidade de ${objeto}, conforme especificado no Termo de Referência – TR constante dos autos;` }] }),
    bloco({ recuo: true, partes: [{ texto: `Considerando a proposta apresentada ${fornecedor}, bem como os documentos exigidos para comprovação da sua habilitação;` }] }),
    bloco({ recuo: true, partes: [{ texto: "Considerando a justificativa e os fundamentos fático-legais apresentados pelo Agente de Contratação;" }] }),
  );
  if (direta) {
    blocos.push(
      bloco({ recuo: true, partes: [{ texto: "Considerando o que dispõe o art. 72 da Lei nº 14.133, de 2021, notadamente ao que expressa seu inciso III:" }] }),
      bloco({ cita: true, partes: [{ texto: "Art. 72. O processo de contratação direta, que compreende os casos de inexigibilidade e de dispensa de licitação, deverá ser instruído com os seguintes documentos:" }] }),
      bloco({ cita: true, junto: true, partes: [{ texto: "[...]" }] }),
      bloco({ cita: true, partes: [{ texto: "III - parecer jurídico e pareceres técnicos, se for o caso, que demonstrem o atendimento dos requisitos exigidos;" }] }),
      bloco({ cita: true, junto: true, partes: [{ texto: "[...]" }] }),
    );
  } else {
    blocos.push(bloco({ recuo: true, partes: [{ texto: "Considerando o que dispõe a Lei nº 14.133, de 2021, notadamente quanto à necessidade de parecer jurídico e de pareceres técnicos que demonstrem o atendimento dos requisitos exigidos;" }] }));
  }
  blocos.push(
    bloco({ recuo: true, partes: [{ texto: "Considerando assim, e por fim, que a referida contratação deve em tudo atender a lei e a essência de todos os princípios aplicáveis que norteiam as atividades da Administração Pública," }] }),
    bloco({ recuo: true, partes: [{ texto: "SOLICITA, ", negrito: true }, { texto: "a Vossas Senhorias, que emita Parecer Jurídico e Parecer Técnico exercitando o controle de legalidade, cuja conclusão nesse sentido deve ser expressa, caso o processo assim demande. Expressa também deve ser orientação quanto à possibilidade de adjudicação, homologação e autorização para contratação." }] }),
    bloco({ recuo: true, partes: [{ texto: "Sem mais para o momento, subscrevo." }] }),
    bloco({ direita: true, partes: [{ texto: dataCompleta }] }),
    bloco({ centro: true, junto: true, antes: true, partes: [{ texto: assinante, negrito: true }] }),
    bloco({ centro: true, junto: true, partes: [{ texto: funcaoFinal }] }),
  );
  const numeroArquivo = `Solicitação de parecer ${numero.replaceAll("/", "-")}`;
  if (timbre.arquivo) {
    const arquivo = await termoNoTimbrado(timbre.arquivo, blocos);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = `${numeroArquivo}.docx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    return;
  }
  const marca = timbre.imagem.startsWith("data:image/")
    ? `<p style="text-align:center;margin:0;"><img src="${timbre.imagem}" width="78" height="103" alt=""></p>`
    : "";
  const corpo = blocos
    .map((bloco) => {
      const classe = bloco.direita ? "direita" : bloco.italico ? "nota" : bloco.titulo ? "titulo" : bloco.cita ? "cita" : bloco.centro ? "centro" : bloco.recuo ? "recuo" : bloco.antes ? "assinatura" : "ident";
      const texto = bloco.partes.map((parte) => (parte.negrito || bloco.titulo ? `<b>${escaparHtml(parte.texto)}</b>` : escaparHtml(parte.texto))).join("");
      return `<p class="${classe}">${texto}</p>`;
    })
    .join("");
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'>
<style>
body, p { font-family: Arial, sans-serif; font-size: 11pt; color: #111; }
p { margin: 0 0 12pt; line-height: 1.15; text-align: justify; font-size: 11pt; }
.titulo { text-align: center; font-weight: bold; font-size: 11pt; margin: 0; }
.nota { text-align: center; font-style: italic; font-size: 9pt; font-weight: normal; margin: 0 0 12pt; }
.ident { text-align: left; margin: 0; }
.recuo { text-indent: 1.25cm; }
.cita { margin-left: 1.25cm; text-indent: 0; }
.centro { text-align: center; text-indent: 0; margin: 0; }
.direita { text-align: right; text-indent: 0; margin: 0 0 12pt; }
.assinatura { text-align: center; text-indent: 0; margin: 42pt 0 0; }
.timbre { text-align: center; color: #1F3864; font-weight: bold; font-size: 14pt; line-height: 1.1; margin: 0; }
.rodape { text-align: center; color: #1F3864; font-size: 10pt; line-height: 1.3; margin: 0; }
.linha { border: 0; border-top: 1.5pt solid #1F3864; margin: 8pt 0 14pt; }
</style>
</head><body>
${marca}
${timbre.linha1.trim() ? `<p class="timbre">${escaparHtml(timbre.linha1.trim())}</p>` : ""}
${timbre.linha2.trim() ? `<p class="timbre">${escaparHtml(timbre.linha2.trim())}</p>` : ""}
<hr class="linha">
${corpo}
<hr class="linha">
${timbre.rodape1.trim() ? `<p class="rodape"><b>${escaparHtml(timbre.rodape1.trim())}</b></p>` : ""}
${timbre.rodape2.trim() ? `<p class="rodape">${escaparHtml(timbre.rodape2.trim())}</p>` : ""}
</body></html>`;
  const arquivo = new Blob(["\ufeff", html], { type: "application/msword" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = `${numeroArquivo}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

function grupoExtenso(valor: number): string {
  const unidades = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const dezenas = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  const centenas = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  if (valor === 0) return "";
  if (valor === 100) return "cem";
  const partes: string[] = [];
  const centena = Math.floor(valor / 100);
  const resto = valor % 100;
  if (centena) partes.push(centenas[centena]);
  if (resto > 0 && resto < 20) partes.push(unidades[resto]);
  else if (resto >= 20) {
    const dezena = Math.floor(resto / 10);
    const unidade = resto % 10;
    partes.push(unidade ? `${dezenas[dezena]} e ${unidades[unidade]}` : dezenas[dezena]);
  }
  return partes.join(" e ");
}

function numeroPorExtenso(valor: number): string {
  if (valor === 0) return "zero";
  const blocos = [
    { n: Math.floor(valor / 1_000_000), um: "milhão", varios: "milhões" },
    { n: Math.floor(valor / 1000) % 1000, um: "mil", varios: "mil" },
    { n: valor % 1000, um: "", varios: "" },
  ];
  const textos = blocos.flatMap((bloco) => {
    if (!bloco.n) return [];
    if (!bloco.um) return [grupoExtenso(bloco.n)];
    if (bloco.um === "mil") return [bloco.n === 1 ? "mil" : `${grupoExtenso(bloco.n)} mil`];
    return [`${bloco.n === 1 ? "um" : grupoExtenso(bloco.n)} ${bloco.n === 1 ? bloco.um : bloco.varios}`];
  });
  if (textos.length === 1) return textos[0];
  const resto = valor % 1000;
  const liga = resto > 0 && (resto < 100 || resto % 100 === 0) ? " e " : " ";
  return `${textos.slice(0, -1).join(" ")}${liga}${textos.at(-1)}`;
}

function reaisPorExtenso(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const cents = centavos % 100;
  const moeda = reais === 1 ? "real" : "reais";
  if (cents === 0) return `${numeroPorExtenso(reais)} ${moeda}`;
  const fracao = cents === 1 ? "centavo" : "centavos";
  return `${numeroPorExtenso(reais)} ${moeda} e ${numeroPorExtenso(cents)} ${fracao}`;
}

function reaisDocumento(centavos: number) {
  return formatarReais(centavos).replace(/\u00a0/g, " ");
}

function nomeTabelaCotacao(nome: string, colunas: number) {
  const limpo = nome.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
  const largura = Math.floor(9026 / Math.max(colunas, 1));
  const cabe = Math.max(6, Math.floor((largura - 220) / 130));
  if (limpo.length <= cabe) return limpo;
  return limpo.split(" ")[0] || limpo;
}

function artigoDaJustificativa(fundamento: string) {
  const limpo = fundamento.replace(/\s+da lei 14\.133 de 2021$/i, "").trim();
  const artigo = limpo.match(/artigo\s+(\d+)/i)?.[1];
  const inciso = limpo.match(/inciso\s+([IVXLCDM]+|\d+)/i)?.[1];
  const alinea = limpo.match(/alínea\s+([a-z])/i)?.[1];
  if (!artigo) return limpo.charAt(0).toLocaleUpperCase("pt-BR") + limpo.slice(1);
  const meio = [inciso ? `inciso ${inciso}` : "", alinea ? `alínea ${alinea}` : ""].filter(Boolean).join(", ");
  return `Art. ${artigo}${meio ? `, ${meio}` : ""}, da Lei nº 14.133/2021`;
}

function colocada(ordem: number) {
  const nomes = ["primeira", "segunda", "terceira", "quarta", "quinta", "sexta", "sétima", "oitava", "nona", "décima"];
  return nomes[ordem - 1] ?? `${ordem}ª`;
}

async function baixarPrevisao(
  processo: ProcessoAdmin,
  timbre: TimbradoEquipe,
  contador: ContadorPrevisao,
  linhas: { dotacao: string; ficha: string; fonte: string }[],
) {
  const objeto = pontoFinal(processo.objeto.trim() || "da contratação descrita nos autos");
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const cidade = timbre.linha2.trim() || (timbre.arquivo ? await cidadeDoTimbrado(timbre.arquivo) : "") || timbre.linha1.trim();
  const dataCompleta = cidade ? `${cidade}, ${data}.` : `${data}.`;
  const assinante = contador.tipo === "terceirizado" ? contador.nomeRt : contador.nome;
  const bloco = (item: BlocoTermo): BlocoTermo => ({ ...item, tamanho: item.tamanho ?? 22 });
  const blocos: BlocoTermo[] = [
    bloco({ titulo: true, junto: true, partes: [{ texto: "PREVISÃO DE RECURSO ORÇAMENTÁRIOS" }] }),
    bloco({ justo: true, junto: true, antes: true, partes: [{ texto: "Ref.: ", negrito: true }, { texto: objeto }] }),
    bloco({ junto: true, partes: [{ texto: " " }] }),
    bloco({ recuo: true, partes: [{ texto: "Declaro que existe provisão de recursos orçamentários à conta da dotação orçamentária:" }] }),
    bloco({
      partes: [],
      larguras: [48, 12, 40],
      tabela: [["DOTAÇÃO", "FICHA", "FONTE/ORIGEM"], ...linhas.map((item) => [item.dotacao, item.ficha, item.fonte])],
    }),
    bloco({ direita: true, antes: true, partes: [{ texto: dataCompleta }] }),
    bloco({ centro: true, junto: true, antes: true, partes: [{ texto: assinante, negrito: true }] }),
    bloco({ centro: true, junto: true, partes: [{ texto: contador.funcao }] }),
    bloco({ centro: true, junto: true, partes: [{ texto: contador.registro }] }),
  ];
  const numeroArquivo = `Previsão de recurso orçamentários ${numero.replaceAll("/", "-")}`;
  if (timbre.arquivo) {
    const arquivo = await termoNoTimbrado(timbre.arquivo, blocos);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = `${numeroArquivo}.docx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    return;
  }
  const marca = timbre.imagem.startsWith("data:image/") ? `<p style="text-align:center;margin:0;"><img src="${timbre.imagem}" width="78" height="103" alt=""></p>` : "";
  const corpo = blocos
    .map((item) => {
      if (item.tabela) {
        const tabela = item.tabela.map((linha, indice) => `<tr>${linha.map((celula) => `<${indice === 0 ? "th" : "td"}>${escaparHtml(celula).replaceAll("\n", "<br>")}</${indice === 0 ? "th" : "td"}>`).join("")}</tr>`).join("");
        return `<table>${tabela}</table>`;
      }
      const classe = item.direita ? "direita" : item.titulo ? "titulo" : item.centro ? "centro" : item.recuo ? "recuo" : item.justo ? "justo" : "ident";
      const texto = item.partes.map((parte) => (parte.negrito || item.titulo ? `<b>${escaparHtml(parte.texto)}</b>` : escaparHtml(parte.texto))).join("");
      return `<p class="${classe}">${texto}</p>`;
    })
    .join("");
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'>
<style>
body, p, td, th { font-family: Arial, sans-serif; font-size: 11pt; color: #111; }
p { margin: 0 0 12pt; line-height: 1.15; }
.titulo { text-align: center; font-weight: bold; margin: 0; }
.ident { text-align: left; margin: 0; }
.justo { text-align: justify; margin: 0; }
.recuo { text-indent: 1.25cm; text-align: justify; }
.centro { text-align: center; text-indent: 0; margin: 0; }
.direita { text-align: right; text-indent: 0; margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 12pt 0; }
th, td { border: 1px solid #111; text-align: center; padding: 4pt; }
th { background: #f3f3f3; }
.timbre { text-align: center; color: #1F3864; font-weight: bold; font-size: 14pt; line-height: 1.1; margin: 0; }
.rodape { text-align: center; color: #1F3864; font-size: 10pt; line-height: 1.3; margin: 0; }
.linha { border: 0; border-top: 1.5pt solid #1F3864; margin: 8pt 0 14pt; }
</style></head><body>
${marca}
${timbre.linha1.trim() ? `<p class="timbre">${escaparHtml(timbre.linha1.trim())}</p>` : ""}
${timbre.linha2.trim() ? `<p class="timbre">${escaparHtml(timbre.linha2.trim())}</p>` : ""}
<hr class="linha">
${corpo}
<hr class="linha">
${timbre.rodape1.trim() ? `<p class="rodape"><b>${escaparHtml(timbre.rodape1.trim())}</b></p>` : ""}
${timbre.rodape2.trim() ? `<p class="rodape">${escaparHtml(timbre.rodape2.trim())}</p>` : ""}
</body></html>`;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([html], { type: "application/msword" }));
  link.download = `${numeroArquivo}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

async function baixarJustificativa(
  processo: ProcessoAdmin,
  timbre: TimbradoEquipe,
  fundamento: string,
  assinante: string,
  funcao: string,
  desclassificados: { indice: number; motivo: string }[],
) {
  const todos = processo.cotacoes.flatMap((cotacao) => cotacao.fornecedores);
  const fornecedores = todos.filter((item) => item.fornecedor.trim() && item.valorCentavos > 0);
  if (!fornecedores.length) throw new Error("Este processo ainda não tem cotação.");
  const motivos = new Map(desclassificados.map((item) => [item.indice, item.motivo.trim()]));
  const ordem = todos
    .map((item, indice) => ({ ...item, indice }))
    .filter((item) => item.fornecedor.trim() && item.valorCentavos > 0)
    .sort((a, b) => a.valorCentavos - b.valorCentavos || a.indice - b.indice);
  const escolhido = ordem.find((item) => !motivos.has(item.indice));
  if (!escolhido) throw new Error("É preciso permanecer ao menos um fornecedor apto.");
  const soma = fornecedores.reduce((total, item) => total + item.valorCentavos, 0);
  const media = Math.round(soma / fornecedores.length);
  const posicao = (item: (typeof ordem)[number]) => ordem.findIndex((atual) => atual.indice === item.indice);
  const comparacaoPartes = (centavos: number): { texto: string; negrito?: boolean }[] =>
    centavos < media
      ? [{ texto: "abaixo do preço médio", negrito: true }, { texto: " de mercado" }]
      : [{ texto: "compatível com o preço médio", negrito: true }, { texto: " de mercado" }];
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const peca =
    processo.tipo !== "Outros" && processo.tipoNumero != null && processo.tipoAno != null
      ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno}`
      : "";
  const objeto = pontoFinal(processo.objeto.trim() || "da contratação descrita nos autos");
  const quantidade = numeroPorExtenso(fornecedores.length);
  const orcamentos = fornecedores.length === 1 ? "orçamento formal" : "orçamentos formais";
  const valor = reaisDocumento(escolhido.valorCentavos);
  const extenso = reaisPorExtenso(escolhido.valorCentavos);
  const mediaTexto = reaisDocumento(media);
  const artigo = artigoDaJustificativa(fundamento);
  const aposNumero =
    processo.tipo === "Dispensa de Licitação"
      ? "(art. 72 e 75 da Lei 14.133/2021)"
      : processo.tipo === "Inexigibilidade de Licitação"
        ? "(art. 72 e 74 da Lei 14.133/2021)"
        : "";
  const linhaTipo = [peca ? `${processo.tipo}: ${peca}` : processo.tipo, aposNumero].filter(Boolean).join(" ");
  const direta = processo.tipo === "Dispensa de Licitação" || processo.tipo === "Inexigibilidade de Licitação";
  const limite75 = /inciso II do artigo 75/i.test(fundamento);
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const cidade = timbre.linha2.trim() || (timbre.arquivo ? await cidadeDoTimbrado(timbre.arquivo) : "") || timbre.linha1.trim();
  const dataCompleta = cidade ? `${cidade}, ${data}.` : `${data}.`;
  const funcaoFinal = funcao.startsWith("Presidente da Câmara Municipal") && cidade ? `Presidente da Câmara Municipal de ${cidade}` : funcao;
  const anteriores = ordem.filter((item) => motivos.has(item.indice) && posicao(item) < posicao(escolhido));
  const posteriores = ordem.filter((item) => motivos.has(item.indice) && posicao(item) > posicao(escolhido));
  const proposta = (intro: string, item: (typeof ordem)[number], fecho: string): { texto: string; negrito?: boolean }[] => [
    { texto: intro },
    { texto: item.fornecedor, negrito: true },
    { texto: ", no valor de " },
    { texto: reaisDocumento(item.valorCentavos), negrito: true },
    { texto: fecho },
  ];
  const escolha: { texto: string; negrito?: boolean }[] = [];
  if (anteriores.length === 0) {
    escolha.push(
      ...proposta("Dessa forma, a proposta apresentada pela empresa ", escolhido, ", encontra-se "),
      ...comparacaoPartes(escolhido.valorCentavos),
      { texto: " e demonstra compatibilidade de custos, sendo o valor global uma estimativa de gastos para atendimento das demandas durante o exercício." },
    );
  } else {
    anteriores.forEach((item, indice) => {
      const lugar = posicao(item) + 1;
      const motivo = motivos.get(item.indice) ?? "";
      if (indice > 0) escolha.push({ texto: ", " });
      if (lugar === 1) {
        escolha.push(
          ...proposta("Considerando que a proposta apresentada pela empresa ", item, ", encontra-se "),
          ...comparacaoPartes(item.valorCentavos),
          { texto: ` e demonstra compatibilidade de custos, porém, apesar de apresentar menor valor, ${motivo}, sendo assim, inapta para o prosseguimento do processo` },
        );
      } else {
        escolha.push(
          ...proposta(`passamos para a ${colocada(lugar)} colocada `, item, ", porém, "),
          { texto: `${motivo}, sendo assim, inapta para o prosseguimento do processo` },
        );
      }
    });
    const lugar = posicao(escolhido) + 1;
    escolha.push(
      { texto: ", " },
      ...proposta(`passamos para a ${colocada(lugar)} colocada `, escolhido, " que ainda se encontra "),
      ...comparacaoPartes(escolhido.valorCentavos),
      { texto: " e demonstra compatibilidade de custos, sendo o valor global uma estimativa de gastos para atendimento das demandas durante o exercício." },
    );
  }
  if (posteriores.length > 0) {
    escolha.push({ texto: ` Registra-se, ainda, a desclassificação de ${posteriores.map((item) => `${item.fornecedor}, ${motivos.get(item.indice)}`).join("; ")}.` });
  }
  const fecho = anteriores.length === 0
    ? "conforme demonstrado pelo balizador de preço."
    : anteriores.length === 1
      ? "após a inabilitação da primeira colocada, conforme demonstrado pelo balizador de preço."
      : "após a inabilitação das primeiras colocadas, conforme demonstrado pelo balizador de preço.";
  const bloco = (item: BlocoTermo): BlocoTermo => ({ ...item, tamanho: item.tamanho ?? 22 });
  const blocos: BlocoTermo[] = [
    bloco({ titulo: true, junto: true, partes: [{ texto: "JUSTIFICATIVA DO PREÇO E ESCOLHA DO FORNECEDOR" }] }),
    bloco({ centro: true, italico: true, tamanho: 18, partes: [{ texto: "(Lei 14.133 de 01 de abril de 2021)" }] }),
    bloco({ junto: true, partes: [{ texto: "Ref.: ", negrito: true }, { texto: objeto }] }),
    bloco({ junto: true, partes: [{ texto: `Processo Administrativo: ${numero}`, negrito: true }] }),
    bloco({ partes: [{ texto: linhaTipo, negrito: true }] }),
    bloco({ partes: [{ texto: "1. JUSTIFICATIVA DO PREÇO PROPOSTO E BALIZADOR DE MERCADO", negrito: true }] }),
    bloco({
      recuo: true,
      partes: [
        { texto: "O preço global estimado de " },
        { texto: valor, negrito: true },
        { texto: ` (${extenso}) para a aquisição é justificado e demonstrado como vantajoso para a Administração, em cumprimento ao ` },
        { texto: direta ? "Art. 72, inciso VII, da Lei 14.133/2021" : "Lei nº 14.133/2021", negrito: true },
        { texto: "." },
      ],
    }),
    bloco({
      recuo: true,
      partes: [{ texto: `Para balizar o preço, foi realizada uma pesquisa de mercado que incluiu a coleta de ${quantidade} ${orcamentos} com empresas do ramo (anexados a este processo), resultando na seguinte referência de preço:` }],
    }),
    bloco({ partes: [], tabela: [fornecedores.map((item) => nomeTabelaCotacao(item.fornecedor, fornecedores.length)), fornecedores.map((item) => reaisDocumento(item.valorCentavos))] }),
    bloco({ partes: [{ texto: `• Preço Médio de Mercado Apurado: ${mediaTexto}`, negrito: true }] }),
    bloco({ recuo: true, partes: escolha }),
    bloco({
      recuo: true,
      partes: [
        { texto: "Cabe ressaltar que também foi realizada consulta no site oficial do governo federal Portal Nacional de Compras Públicas " },
        { texto: "PNCP (ANEXO AO ETP)", negrito: true },
        { texto: ", a fim de comprovação de compatibilidade de preço com demais órgãos públicos." },
      ],
    }),
    bloco({ partes: [{ texto: "2. FUNDAMENTAÇÃO LEGAL", negrito: true }] }),
    bloco({
      recuo: true,
      partes: [
        { texto: "A presente Justificativa de Preço instrui o processo de " },
        { texto: processo.tipo, negrito: true },
        { texto: ", fundamentado no " },
        { texto: artigo, negrito: true },
        ...(limite75
          ? [
              { texto: ", que se aplica a contratações de serviços e compras de valor inferior a " },
              { texto: "R$ 65.492,11", negrito: true },
              { texto: "." },
            ]
          : [{ texto: "." }]),
      ],
    }),
    bloco({ partes: [{ texto: "3. CONCLUSÃO", negrito: true }] }),
    bloco({
      recuo: true,
      partes: [
        { texto: "Fica comprovado que o preço global proposto de " },
        { texto: valor, negrito: true },
        { texto: " está de acordo com os preços praticados no mercado e é " },
        { texto: "o mais vantajoso", negrito: true },
        { texto: ` para a Administração, ${fecho}` },
      ],
    }),
    bloco({ direita: true, partes: [{ texto: dataCompleta }] }),
    bloco({ centro: true, junto: true, antes: true, partes: [{ texto: assinante, negrito: true }] }),
    bloco({ centro: true, junto: true, partes: [{ texto: funcaoFinal }] }),
  ];
  const numeroArquivo = `Justificativa de preço ${numero.replaceAll("/", "-")}`;
  if (timbre.arquivo) {
    const arquivo = await termoNoTimbrado(timbre.arquivo, blocos);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = `${numeroArquivo}.docx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    return;
  }
  const marca = timbre.imagem.startsWith("data:image/") ? `<p style="text-align:center;margin:0;"><img src="${timbre.imagem}" width="78" height="103" alt=""></p>` : "";
  const corpo = blocos
    .map((item) => {
      if (item.tabela) {
        const linhas = item.tabela
          .map((linha, indice) => `<tr>${linha.map((celula) => `<${indice === 0 ? "th" : "td"}>${escaparHtml(celula)}</${indice === 0 ? "th" : "td"}>`).join("")}</tr>`)
          .join("");
        return `<table>${linhas}</table>`;
      }
      const classe = item.direita ? "direita" : item.italico ? "nota" : item.titulo ? "titulo" : item.centro ? "centro" : item.recuo ? "recuo" : "ident";
      const texto = item.partes.map((parte) => (parte.negrito || item.titulo ? `<b>${escaparHtml(parte.texto)}</b>` : escaparHtml(parte.texto))).join("");
      return `<p class="${classe}">${texto}</p>`;
    })
    .join("");
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'>
<style>
body, p, td, th { font-family: Arial, sans-serif; font-size: 11pt; color: #111; }
p { margin: 0 0 12pt; line-height: 1.15; text-align: justify; }
.titulo { text-align: center; font-weight: bold; margin: 0; }
.nota { text-align: center; font-style: italic; font-size: 9pt; margin: 0 0 12pt; }
.ident { text-align: left; margin: 0; }
.recuo { text-indent: 1.25cm; }
.centro { text-align: center; text-indent: 0; margin: 0; }
.direita { text-align: right; text-indent: 0; }
table { width: 100%; border-collapse: collapse; margin: 0 0 12pt; }
th, td { border: 1px solid #111; text-align: center; padding: 4pt; white-space: nowrap; }
th { background: #f3f3f3; }
.timbre { text-align: center; color: #1F3864; font-weight: bold; font-size: 14pt; line-height: 1.1; margin: 0; }
.rodape { text-align: center; color: #1F3864; font-size: 10pt; line-height: 1.3; margin: 0; }
.linha { border: 0; border-top: 1.5pt solid #1F3864; margin: 8pt 0 14pt; }
</style></head><body>
${marca}
${timbre.linha1.trim() ? `<p class="timbre">${escaparHtml(timbre.linha1.trim())}</p>` : ""}
${timbre.linha2.trim() ? `<p class="timbre">${escaparHtml(timbre.linha2.trim())}</p>` : ""}
<hr class="linha">
${corpo}
<hr class="linha">
${timbre.rodape1.trim() ? `<p class="rodape"><b>${escaparHtml(timbre.rodape1.trim())}</b></p>` : ""}
${timbre.rodape2.trim() ? `<p class="rodape">${escaparHtml(timbre.rodape2.trim())}</p>` : ""}
</body></html>`;
  const arquivo = new Blob(["\ufeff", html], { type: "application/msword" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = `${numeroArquivo}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

function blocoCapa(processo: ProcessoAdmin, volume: number | null = null) {
  const numero = processo.numero ? rotuloNumero(processo.numero, processo.numeroAno) : "—";
  const tipoNumero =
    processo.tipo !== "Outros" && processo.tipoNumero != null
      ? `${String(processo.tipoNumero).padStart(2, "0")}/${processo.tipoAno ?? ""}`
      : "";
  const bloco = document.createElement("section");
  bloco.className = "capa-item";
  const regua = () => {
    const linha = document.createElement("div");
    linha.className = "capa-regua";
    return linha;
  };
  const caixa = document.createElement("div");
  caixa.className = "capa-caixa";
  const linhaProcesso = document.createElement("p");
  linhaProcesso.textContent = `Processo Administrativo: ${numero}`;
  const linhaTipo = document.createElement("p");
  linhaTipo.textContent = tipoNumero ? `${processo.tipo}: ${tipoNumero}` : processo.tipo;
  caixa.append(linhaProcesso, linhaTipo);
  const titulo = document.createElement("p");
  titulo.className = "capa-objeto-titulo";
  titulo.textContent = "OBJETO:";
  const objeto = document.createElement("div");
  objeto.className = "capa-objeto";
  objeto.textContent = processo.objeto.trim();
  bloco.append(regua());
  if (volume && volume >= 1) {
    const topo = document.createElement("p");
    topo.className = "capa-volume";
    topo.textContent = `VOLUME ${romano(volume)}`;
    bloco.append(topo);
  }
  bloco.append(caixa, titulo, objeto, regua());
  return bloco;
}

function alturaCapa(processo: ProcessoAdmin) {
  const linhas = Math.max(1, Math.ceil(processo.objeto.trim().length / 85));
  return 36 + linhas * 5.3;
}

function romano(numero: number) {
  const pares: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let restante = numero;
  let texto = "";
  for (const [valor, letra] of pares) {
    while (restante >= valor) {
      texto += letra;
      restante -= valor;
    }
  }
  return texto;
}

function imprimirCapas(lista: ProcessoAdmin[], volumes: Record<string, number> = {}) {
  if (!lista.length) return;
  const varios = lista.length > 1;
  const grupos: ProcessoAdmin[][] = [];
  if (!varios) {
    grupos.push(lista);
  } else {
    const limite = 257;
    let grupo: ProcessoAdmin[] = [];
    let usados = 0;
    for (const item of lista) {
      const altura = alturaCapa(item);
      const intervalo = grupo.length ? 5 : 0;
      if (grupo.length >= 4 || (grupo.length > 0 && usados + intervalo + altura > limite)) {
        grupos.push(grupo);
        grupo = [item];
        usados = altura;
      } else {
        grupo.push(item);
        usados += intervalo + altura;
      }
    }
    if (grupo.length) grupos.push(grupo);
  }
  const folhas = grupos.map((grupo) => {
    const folha = document.createElement("article");
    folha.className = varios ? "capa-processo capa-varias" : "capa-processo";
    grupo.forEach((item) => folha.append(blocoCapa(item, volumes[item.id] ?? null)));
    return folha;
  });
  folhas.forEach((folha) => document.body.appendChild(folha));
  document.body.classList.add("imprimindo-capa");
  const voltar = () => {
    folhas.forEach((folha) => folha.remove());
    document.body.classList.remove("imprimindo-capa");
  };
  window.addEventListener("afterprint", voltar, { once: true });
  window.print();
}

function finalidadeDoObjeto(objeto: string) {
  let texto = objeto.replace(/\s+/g, " ").trim();
  if (!texto) return "";
  const cortes = [
    ",",
    ";",
    ":",
    " destinado",
    " destinada",
    " destinados",
    " destinadas",
    " visando",
    " a fim de",
    " conforme",
    " nos termos",
    " de acordo com",
    " para atender",
    " para uso",
    " para suprir",
    " para a ",
    " para o ",
    " para os ",
    " para as ",
    " com vistas",
    " em atendimento",
    " objetivando",
    " cujo ",
    " que visa",
    " instalad",
    " pertencente",
    " existente",
    " localizad",
  ];
  const menor = texto.toLocaleLowerCase("pt-BR");
  let fim = texto.length;
  for (const marca of cortes) {
    const em = menor.indexOf(marca);
    if (em >= 16 && em < fim) fim = em;
  }
  texto = texto.slice(0, fim);
  const inicios = [
    /^(?:o presente (?:processo|procedimento|contrato) tem por objeto(?:\s+a|\s+o)?)\s+/i,
    /^(?:objeto\s*:\s*)/i,
    /^(?:contrata[cç][aã]o de (?:empresa|pessoa jur[ií]dica|sociedade)(?:\s+especializada)?(?:\s+(?:em|na|no|para))?(?:\s+(?:a|o))?(?:\s+presta[cç][aã]o de)?)\s+/i,
    /^(?:presta[cç][aã]o de servi[cç]os de)\s+/i,
  ];
  for (const regra of inicios) texto = texto.replace(regra, "");
  texto = texto.replace(/^(?:a|o|as|os)\s+/i, "");
  texto = texto.replace(/\s*\([^)]*\)\s*/g, " ");
  texto = texto.replace(/[.:;,\-–—]+$/g, "").replace(/\s+/g, " ").trim();
  const palavras = texto.split(" ").filter(Boolean);
  if (palavras.length > 14) {
    const finais = new Set(["de", "da", "do", "das", "dos", "para", "com", "em", "e", "a", "o", "as", "os", "na", "no", "que", "por"]);
    let quantidade = 12;
    while (quantidade > 6 && finais.has(palavras[quantidade - 1].toLocaleLowerCase("pt-BR"))) quantidade -= 1;
    texto = palavras.slice(0, quantidade).join(" ");
  }
  texto = texto.toLocaleUpperCase("pt-BR");
  return texto.replace(/\s+(DE|DA|DO|DAS|DOS|PARA|COM|EM|E|A|O|À|AO|AS|OS|NA|NO|NAS|NOS|QUE|POR)$/u, "").trim();
}

function Info({ rotulo, valor, largo, justificar, copiar, extra }: { rotulo: string; valor: string; largo?: boolean; justificar?: boolean; copiar?: boolean; extra?: ReactNode }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className={largo ? "col-span-2" : undefined}>
      <dt className="flex items-center gap-1 text-xs text-muted">
        {rotulo}
        {copiar && valor !== "—" ? (
          <button
            type="button"
            aria-label="Copiar o objeto em maiúsculas"
            title={copiado ? "Copiado" : "Copiar em maiúsculas"}
            onClick={() => {
              void navigator.clipboard.writeText(valor.toLocaleUpperCase("pt-BR")).then(() => {
                setCopiado(true);
                window.setTimeout(() => setCopiado(false), 1500);
              });
            }}
            className="grid size-6 place-items-center rounded-md text-muted"
          >
            {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </button>
        ) : null}
        {extra}
      </dt>
      <dd className={justificar ? "text-justify text-ink" : "text-ink"}>{valor}</dd>
    </div>
  );
}

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm font-medium text-ink">
      {label}
      {children}
    </label>
  );
}

function Resumo({ valor, rotulo, tom, indice }: { valor: number; rotulo: string; tom?: "seal" | "brass" | "pine"; indice?: number }) {
  const cor = indice != null ? `resumo-${indice % 7}` : tom === "seal" ? "text-seal" : tom === "brass" ? "text-brass" : "text-pine";
  return (
    <div className="rounded-2xl border border-line bg-sheet px-3 py-3">
      <p className={`font-display text-3xl leading-none ${cor}`}>{valor}</p>
      <p className="mt-1 text-xs leading-tight text-muted">{rotulo}</p>
    </div>
  );
}

function useTelaPequena() {
  const [pequena, setPequena] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const aplicar = () => setPequena(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);
  return pequena;
}

function GuiaBotao({ ativo, onClick, children, className = "" }: { ativo: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium whitespace-nowrap " +
        className +
        " " +
        (ativo ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink")
      }
    >
      {children}
    </button>
  );
}

function Aba({
  ativo,
  onClick,
  children,
  ink,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
  ink?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "h-10 shrink-0 rounded-full px-3 text-sm font-medium " +
        (ativo ? (ink ? "bg-ink text-sheet" : "bg-pine text-sheet") : "border border-line bg-sheet text-ink")
      }
    >
      {children}
    </button>
  );
}
