Feature: Network split
  As a participant, I want to know when my actions were discarded after a
  network split, so that I am not misled about the app state (G3).

  Traces: US-09, IN-07, IN-10.

  Background:
    Given Ana, Ben, Chloe and Dan joined a session in that order
    And Ana is the leader

  @SC-27
  Scenario: Each group of a network split goes on with its own leader
    When a network split separates Ana and Ben from Chloe and Dan
    Then within 10 seconds Chloe is the leader of the group of Chloe and Dan
    And Ana stays the leader of the group of Ana and Ben

  @SC-28
  Scenario: One branch is kept when the groups of a network split are linked again
    Given a network split separated Ana and Ben from Chloe and Dan
    And each group accepted actions of its own
    When Chloe comes back through a reconnection with Ana
    Then Ana, Ben, Chloe and Dan show the app state of one kept branch
    And the participants whose actions were discarded are told so
