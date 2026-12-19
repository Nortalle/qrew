Feature: Create a session
  As a creator, I want to create a session with one of Qrew's apps, so that
  people nearby can join me (G1, G2).

  Traces: US-01, US-13, IN-01, IN-13.

  @SC-01
  Scenario: The creator of a session is its first leader
    Given Ana has opened Qrew
    When Ana creates a session with an app that accepts from 1 to 8 participants
    Then Ana is the only participant of the session
    And Ana is the leader
    And the app runs on Ana's device

  @SC-02
  Scenario: An app waits for its minimum number of participants
    Given Ana has opened Qrew
    When Ana creates a session with an app that accepts from 2 to 4 participants
    Then Ana's device shows that 1 more participant is needed
    And the app does not run yet

  @SC-03
  Scenario: An app starts once it has its minimum number of participants
    Given Ana has created a session with an app that accepts from 2 to 4 participants
    When Ben joins the session
    Then the app runs on Ana's and Ben's devices
