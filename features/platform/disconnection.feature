Feature: Disconnection and resume
  As a participant, I want to know who is disconnected, myself included, so
  that we understand why the app waits (G3, G4).
  As a participant, I want to come back where I was after a disconnection or a
  page reload, so that a short disconnection does not end the activity (G4).

  Traces: US-07, US-08, IN-05, IN-08, IN-09, decision D-04.

  Background:
    Given Ana, Ben and Chloe are participants of a session
    And Ana is the leader

  @SC-22
  Scenario: The other participants are told that a participant is disconnected
    When Ben is disconnected
    Then Ana's and Chloe's devices show that Ben is disconnected

  @SC-23
  Scenario: A participant is told that their device is disconnected from the others
    When Ben is disconnected
    Then Ben's device shows that it is disconnected from Ana and Chloe

  @SC-24
  Scenario: A disconnected participant resumes through a QR handshake with any participant
    Given Ben was disconnected
    And Ana and Chloe applied new actions since then
    When Ben comes back through a reconnection with Chloe
    Then Ben has a link with Ana and with Chloe
    And Ben's device shows the current app state
    And every participant sees Ben under the same display name as before the disconnection

  @SC-25
  Scenario: A participant whose page was reloaded resumes from the current app state
    Given Ben's page was reloaded
    And Ana and Chloe applied new actions since then
    When Ben comes back through a reconnection with Ana
    Then Ben is the same participant as before the reload
    And Ben's device shows the current app state

  @SC-26
  Scenario: A disconnected participant keeps their place in a full session
    Given the session runs an app that accepts at most 3 participants
    And Ben is disconnected
    When Dan tries to join the session through a QR handshake with Ana
    Then Dan's device tells him that the session is full
    And Ben is still a participant of the session
