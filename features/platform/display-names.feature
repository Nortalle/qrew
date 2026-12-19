Feature: Display names
  As a participant, I want the others to know me by a display name,
  so that we know who is disconnected or whose turn it is (G2, G4).

  Traces: US-02, IN-12.

  Background:
    Given Ana has created a session under the display name "Ana"

  @SC-04
  Scenario: A newcomer chooses a display name
    When Ben joins the session under the display name "Ben"
    Then every participant sees Ben as "Ben"

  @SC-05
  Scenario: A newcomer who chooses no display name gets a default one
    When Ben joins the session without choosing a display name
    Then every participant sees Ben as "Participant" followed by a number that no other participant has
