// @file: frontend/src/context/AnaDadosContext.jsx

import { createContext, useContext, useEffect, useState } from "react";
import { buscarEstacoesANA, buscarMediasDiariasUF } from "@services/anaService";

const AnaDadosContext = createContext();

export function AnaDadosProvider({ children }) {
  const [dados, setDados] = useState(null);
  const [dashboard, setDashboard] = useState(null);     // ← NOVO: guarda { dashboard_resumo, series }
  const [mediasPontos, setMediasPontos] = useState([]); // segue expondo a série para o gráfico
  const [mediaChuvaGeral, setMediaChuvaGeral] = useState(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(null);

  async function carregarTudo({ showLoading = true } = {}) {
    // Quando showLoading for false, não ativamos o indicador global `loading`.
    if (showLoading) setLoading(true);
    setErro(null);
    try {
      const inventario = await buscarEstacoesANA();
      setDados(inventario);

      const resp = await buscarMediasDiariasUF(); // { dashboard_resumo, series }
      setDashboard(resp);
      const series = Array.isArray(resp?.series) ? resp.series : [];
      setMediasPontos(series);

      const last = series.length ? series[series.length - 1] : null;
      setMediaChuvaGeral(typeof last?.media === "number" ? last.media : null);
    } catch (e) {
      setErro(e);
      setDashboard(null);
      setMediasPontos([]);
      setMediaChuvaGeral(null);
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  useEffect(() => {
    // Executa a primeira carga imediatamente (com loader)
    carregarTudo({ showLoading: true });

    // Recarrega periodicamente (15 minutos atualmente) — sem mostrar loader completo
    const intervalo = setInterval(() => {
      carregarTudo({ showLoading: false });
    }, 15 * 60 * 1000);

    // Cleanup ao desmontar
    return () => clearInterval(intervalo);
  }, []);

  return (
    <AnaDadosContext.Provider
      value={{
        dados,
        dashboard,          // ← use isto no DashboardIndicadores
        mediasPontos,       // usado pelo gráfico
        mediaChuvaGeral,
        loading,
        erro,
        refresh: carregarTudo
      }}
    >
      {children}
    </AnaDadosContext.Provider>
  );
}

export function useAnaDados() {
  return useContext(AnaDadosContext);
}
