# Tokki Defense Game Plan

## Core Concept

Tokki Defense is a mobile-first 2D side-scrolling martial arts action game.

The first playable version focuses on:

- simple stick-figure characters
- names displayed above each character for identification
- hairstyle silhouettes to distinguish gender and personality
- black-and-white line-based combat effects
- deep fighting-game-style command inputs
- a revenge-driven regression story
- progression through martial ranks
- shops, daily rewards, and offline training

The visual style should stay simple, but the action should feel sharp through hit stop, camera shake, line bursts, afterimages, shockwaves, and fast command response.

## Story Premise

The protagonist is falsely accused of stealing a treasure from the Martial Alliance.

They insist they are innocent, but no one believes them. Martial artists begin hunting them as a public enemy of the martial world.

While fleeing, the protagonist discovers the stolen Martial Alliance treasure hidden inside the sword sheath they always carry. This proves that someone deliberately planted the treasure and framed them.

Before they can reveal the truth, they are cornered and driven to death. At the final moment, the treasure activates and sends them back to the past.

After returning, the protagonist decides not to be merciful this time. Their goal is to find the person who framed them, uncover the conspiracy, and take revenge without hesitation.

Player choices shape the protagonist's path:

- `Heroic Wanderer`: acts with restraint and protects innocents
- `Cold Avenger`: focuses on revenge but avoids needless cruelty
- `Martial Public Enemy`: uses fear, violence, and infamy to survive

## MVP Story Flow

The first version should include a playable prologue:

1. The protagonist is accused of stealing the Martial Alliance treasure.
2. Pursuers refuse to listen and attack.
3. The protagonist discovers the treasure hidden in their sword sheath.
4. The treasure activates at the moment of death.
5. The protagonist regresses to an earlier point in time.
6. The player makes the first major choice after regression.
7. The choice changes alignment and affects later shop access.

## Combat System

Combat uses a fighting-game-style command system.

Inputs:

- movement directions through a mobile D-pad
- four attack buttons:
  - right punch
  - left punch
  - right kick
  - left kick

The command engine records recent direction and attack inputs, then matches them against known techniques.

Combat should support:

- basic attacks
- command skills
- combo strings
- grabs
- launchers
- knockback
- down state
- internal energy costs
- hit stop
- camera shake
- black-and-white line effects

Keyboard controls should also exist for development and desktop testing.

## Ultimate Skill Rule

Ultimate techniques exist from the beginning, but early characters are not skilled enough to use them easily.

At low rank, an ultimate has a long and difficult command and costs a large amount of internal energy. As the player reaches higher martial ranks, the command becomes shorter and easier.

Example command progression:

- `Third-rate Warrior`: forward, down, forward, back, forward, right punch, left punch, right kick
- `First-rate Warrior`: forward, down, forward, right punch, left punch
- `Transformation Realm`: forward, forward, right punch

This makes ultimate skills feel like abilities the character always had access to in theory, but only becomes practical as their mastery grows.

## Martial Ranks

Initial rank progression:

1. Third-rate Warrior
2. Second-rate Warrior
3. First-rate Warrior
4. Peak Warrior
5. Supreme Peak Warrior
6. Transformation Realm

Rank affects:

- maximum internal energy
- command difficulty
- skill cost
- damage scaling
- access to advanced shop items
- story reputation

## Shop System

The first version includes a general shop, with room for alignment-based shop branches.

Shop item categories:

- healing medicine
- internal energy recovery medicine
- spirit herbs
- elixirs
- manual fragments
- training support items

Currency:

- `Silver`: earned through combat and daily rewards
- `Contribution`: gained through heroic or orthodox choices
- `Infamy`: gained through ruthless or public-enemy choices

Alignment-based shop direction:

- Heroic Wanderer: sect shop and contribution-based rewards
- Martial Public Enemy: black market and infamy-based trades
- Cold Avenger: general shop with neutral access

The MVP should implement a simple shop UI and data model first, then use alignment as a requirement for selected items.

## Offline Training And Daily Rewards

When the player returns after being away, the game treats the absence as closed-door training.

The game should show a message such as:

> You have finished closed-door training.

Daily reward rules:

- reward can be claimed once per day
- common herbs and low-grade medicine have high probability
- rare elixirs and lucky encounters have low probability
- rewards are saved in local progress

This creates a reason to return without making the game depend on online servers in the MVP.

## Technical Direction

Recommended stack:

- Vite
- TypeScript
- Phaser

The first screen should be the playable game, not a landing page.

MVP storage should use `localStorage`.

Core data models:

- `Fighter`: name, hairstyle, health, internal energy, martial rank, position, combat state
- `CommandMove`: input sequence, rank-based shortened commands, internal energy cost, damage, effect type
- `StoryNode`: dialogue, choices, alignment changes, next node
- `ShopItem`: price, required alignment or currency, effect, rarity
- `PlayerProgress`: alignment, rank, silver, contribution, infamy, last login time, inventory, completed story nodes

## MVP Acceptance Checklist

- Game opens directly into a playable screen.
- Mobile layout has a D-pad and four attack buttons.
- Desktop keyboard controls work for testing.
- Stick-figure characters render with names above their heads.
- Hairstyles distinguish character type at a glance.
- At least one enemy can be fought in the prologue.
- Command input history can trigger basic skills and at least one ultimate.
- The same ultimate has shorter commands at higher martial ranks.
- Internal energy limits ultimate usage.
- Black-and-white skill effects are visually distinct.
- Prologue choices change alignment.
- Shop can sell and apply basic items.
- Alignment can gate at least one shop item.
- Daily reward and closed-door training message work through local saved progress.

