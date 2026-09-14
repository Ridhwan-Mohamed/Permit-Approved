<div align="center">

<img src="./public/logo.png" alt="Permit Approved" width="700"/>

### A small RTS / colony-sim about building, gathering, fighting, and keeping your village alive.

[**▶ Play Permit Approved**](https://wavedash.com/games/permit-approved)

</div>

---

## About

**Permit Approved** is a real-time strategy / colony-sim project built around managing a growing village.

Workers gather resources, construct buildings, farm, move around changing environments, and defend the settlement when things go wrong.

A big part of the project has also been experimenting with **RTS navigation and game-AI systems**, especially runtime navmesh updates and dynamic pathfinding.

---

## Gameplay

### 🌾 Build & Farm

Manage workers, gather resources, and grow the settlement.

<img src="./public/farmingAndBuilding.gif" alt="Farming and building gameplay" width="100%"/>

### ⚔️ Fight

Defend the village and manage units during combat.

<img src="./public/fighting.gif" alt="Combat gameplay" width="100%"/>

### 🌲 Forage

Send workers into the environment to gather resources and bring them back to the settlement.

<img src="./public/foraging.gif" alt="Foraging gameplay" width="100%"/>

---

## Navigation & Pathfinding

The game uses navmesh-based pathfinding for unit movement.

I’ve also been working on **runtime navmesh mutation**, allowing parts of the navigation mesh to update as the game world changes instead of rebuilding the entire mesh every time.

[**▶ Open the Navmesh Lab Demo**](https://ridhwan-mohamed.github.io/PermitApproved/examples/navmesh-lab/)

The lab is a separate technical demo for testing navigation changes, blockers, path generation, and runtime mesh updates.

---

## Screenshots

<p align="center">
  <img src="./public/ingame.png" alt="Permit Approved gameplay" width="48%"/>
  <img src="./public/Screenshot%202026-05-17%20182920.png" alt="Permit Approved gameplay screenshot" width="48%"/>
</p>

---

## Built With

* JavaScript / TypeScript
* Phaser
* RTS and colony-sim systems
* Navmeshes and pathfinding
* Runtime navigation updates
* Game AI and unit behaviour

---

<div align="center">

### [▶ Play the game](https://wavedash.com/games/permit-approved)

</div>
