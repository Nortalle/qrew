Feature: Offline use
  As a participant, I want Qrew to work on a Wi-Fi network without Internet
  access, once it was opened online, so that we can use it anywhere (G5).

  Traces: US-11, IN-14.

  @SC-31
  Scenario Outline: Qrew works without Internet access after one online visit, <mode>
    Given Ana and Ben have each opened Qrew online once
    And they open Qrew <mode>
    And their devices are on a Wi-Fi network without Internet access
    And Ana has created a session
    When Ben joins it through a QR handshake with Ana
    Then Ana and Ben have a link

    Examples:
      | mode                 |
      | in the browser       |
      | as an installed app  |
