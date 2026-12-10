import { Router } from "express";
import {
  obtenerResumenGeneral,
  obtenerAveriasMasFrecuentes,
  obtenerRankingJugadores,
} from "../db/statsRepository.js";

export const statsRouter = Router();

statsRouter.get("/resumen", async (req, res) => {
  try {
    res.json(await obtenerResumenGeneral());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "DB_ERROR" });
  }
});

statsRouter.get("/averias-frecuentes", async (req, res) => {
  try {
    res.json(await obtenerAveriasMasFrecuentes());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "DB_ERROR" });
  }
});

statsRouter.get("/ranking-jugadores", async (req, res) => {
  try {
    res.json(await obtenerRankingJugadores());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "DB_ERROR" });
  }
});
